import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type DragEvent,
  type FormEvent,
} from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Image as ImageIcon,
  ImagePlus,
  Send,
  Trash2,
  Upload,
  Video,
  X,
} from 'lucide-react';
import {
  getUserProfileDisplayName,
  type UserProfile,
  type UserProfileSlotId,
} from '../types/directory';
import type { GalleryImage } from '../types/gallery';
import type { PhotoPost, VideoPost } from '../types/posts';
import { toBengaliDigits } from '../utils/bengali';
import { compressChatImage } from '../utils/chatMedia';
import { processBannerImageFile } from '../utils/galleryStorage';
import { parseBulkVideoInput } from '../utils/youtube';

type AdminUploadTab = 'photo' | 'video' | 'banner';

interface GalleryUploadViewProps {
  images: GalleryImage[];
  onAddImages: (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
  activeUser: UserProfile;
  photoPosts: PhotoPost[];
  videoPosts: VideoPost[];
  onCreatePost: (params: {
    authorId: UserProfileSlotId;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    caption: string;
    imageDataUrl: string;
  }) => Promise<string>;
  onDeletePost: (postId: string) => Promise<void>;
  onCreateVideo: (params: {
    authorId: UserProfileSlotId;
    authorName: string;
    authorRoll: string;
    authorClass: UserProfile['className'];
    title: string;
    youtubeUrl: string;
  }) => Promise<string>;
  onDeleteVideo: (videoId: string) => Promise<void>;
}

export default function GalleryUploadView({
  images,
  onAddImages,
  onRemoveImage,
  activeUser,
  photoPosts,
  videoPosts,
  onCreatePost,
  onDeletePost,
  onCreateVideo,
  onDeleteVideo,
}: GalleryUploadViewProps) {
  const [uploadTab, setUploadTab] = useState<AdminUploadTab>('photo');

  // Photo Post (Feed) state
  const [postCaption, setPostCaption] = useState('');
  const [postImageDataUrl, setPostImageDataUrl] = useState('');
  const [isPostDragging, setIsPostDragging] = useState(false);
  const [isProcessingPostImage, setIsProcessingPostImage] = useState(false);
  const [isPublishingPost, setIsPublishingPost] = useState(false);
  const [postFeedback, setPostFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Banner Gallery state
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Bulk Video Post state
  const [videoBulkText, setVideoBulkText] = useState('');
  const [isPublishingVideos, setIsPublishingVideos] = useState(false);
  const [videoUploadProgress, setVideoUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [videoFeedback, setVideoFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const postFileInputRef = useRef<HTMLInputElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const parsedBulkVideos = useMemo(
    () => parseBulkVideoInput(videoBulkText),
    [videoBulkText]
  );

  const activeName = getUserProfileDisplayName(activeUser);

  const handlePostImageFile = async (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setPostFeedback({
        type: 'error',
        message: 'শুধুমাত্র ছবির ফাইল নির্বাচন করুন।',
      });
      return;
    }

    setIsProcessingPostImage(true);
    setPostFeedback(null);

    try {
      const dataUrl = await compressChatImage(file, 800);
      setPostImageDataUrl(dataUrl);
    } catch (err) {
      setPostFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি প্রক্রিয়াকরণ করা যায়নি।',
      });
    } finally {
      setIsProcessingPostImage(false);
      if (postFileInputRef.current) {
        postFileInputRef.current.value = '';
      }
    }
  };

  const handleSubmitPhotoPost = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (
      (!postImageDataUrl && !postCaption.trim()) ||
      isPublishingPost ||
      isProcessingPostImage
    ) {
      return;
    }

    setIsPublishingPost(true);
    setPostFeedback(null);

    try {
      await onCreatePost({
        authorId: activeUser.id,
        authorName: activeName,
        authorRoll: activeUser.roll,
        authorClass: activeUser.className,
        caption: postCaption,
        imageDataUrl: postImageDataUrl,
      });
      setPostCaption('');
      setPostImageDataUrl('');
      setPostFeedback({
        type: 'success',
        message: 'ছবি পোস্ট প্রকাশিত হয়েছে!',
      });
    } catch (err) {
      setPostFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি পোস্ট করা যায়নি।',
      });
    } finally {
      setIsPublishingPost(false);
    }
  };

  const handleFiles = async (fileList: FileList | null) => {
    if (!fileList || fileList.length === 0) return;

    const imageFiles = Array.from(fileList).filter((file) =>
      file.type.startsWith('image/')
    );

    if (imageFiles.length === 0) {
      setFeedback({
        type: 'error',
        message: 'শুধুমাত্র ইমেজ ফাইল নির্বাচন করুন।',
      });
      return;
    }

    setIsProcessing(true);
    setFeedback(null);

    try {
      const processed: Array<{ id: string; name: string; dataUrl: string }> =
        [];
      for (const file of imageFiles) {
        const dataUrl = await processBannerImageFile(file, 1200, 800);
        processed.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          dataUrl,
          name: file.name,
        });
      }

      await onAddImages(processed);
      setFeedback({
        type: 'success',
        message: 'গ্যালারিতে ছবি যুক্ত হয়েছে।',
      });
    } catch (err) {
      setFeedback({
        type: 'error',
        message:
          err instanceof Error ? err.message : 'ছবি আপলোড করা যায়নি।',
      });
    } finally {
      setIsProcessing(false);
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleInputChange = (event: ChangeEvent<HTMLInputElement>) => {
    void handleFiles(event.target.files);
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setIsDragging(false);
    void handleFiles(event.dataTransfer.files);
  };

  const handlePublishBulkVideos = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (isPublishingVideos || parsedBulkVideos.items.length === 0) return;

    setIsPublishingVideos(true);
    setVideoFeedback(null);
    const items = parsedBulkVideos.items;
    setVideoUploadProgress({ done: 0, total: items.length });

    let successCount = 0;
    try {
      // Publish from bottom to top so the first pasted item receives the newest server timestamp and appears first
      for (let i = items.length - 1; i >= 0; i--) {
        const item = items[i];
        await onCreateVideo({
          authorId: activeUser.id,
          authorName: activeName,
          authorRoll: activeUser.roll,
          authorClass: activeUser.className,
          title: item.caption,
          youtubeUrl: item.canonicalUrl,
        });
        successCount += 1;
        setVideoUploadProgress({ done: successCount, total: items.length });
      }

      setVideoBulkText('');
      setVideoFeedback({
        type: 'success',
        message: `${toBengaliDigits(successCount)}টি ভিডিও সফলভাবে পোস্ট হয়েছে!`,
      });
    } catch (err) {
      setVideoFeedback({
        type: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'ভিডিও পোস্ট করা যায়নি। আবার চেষ্টা করুন।',
      });
    } finally {
      setIsPublishingVideos(false);
      setVideoUploadProgress(null);
    }
  };

  return (
    <section
      aria-label="ছবি ও ভিডিও আপলোড"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
          ছবি ও ভিডিও আপলোড
        </h1>

        {/* Three Upload Options: ছবি, ভিডিও & ব্যানার */}
        <div
          role="tablist"
          aria-label="আপলোডের ধরন"
          className="bg-white border border-slate-200 rounded-2xl p-1.5 grid grid-cols-3 gap-1.5 sm:w-auto shadow-xs"
        >
          <button
            type="button"
            role="tab"
            aria-selected={uploadTab === 'photo'}
            onClick={() => setUploadTab('photo')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              uploadTab === 'photo'
                ? 'bg-slate-900 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <ImagePlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ছবি</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={uploadTab === 'video'}
            onClick={() => setUploadTab('video')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              uploadTab === 'video'
                ? 'bg-rose-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <Video className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ভিডিও</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={uploadTab === 'banner'}
            onClick={() => setUploadTab('banner')}
            className={`min-h-[42px] px-3.5 sm:px-4 py-2 rounded-xl flex items-center justify-center gap-1.5 text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              uploadTab === 'banner'
                ? 'bg-indigo-600 text-white shadow-xs'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
            }`}
          >
            <ImageIcon className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>ব্যানার</span>
          </button>
        </div>
      </div>

      {uploadTab === 'photo' ? (
        /* Option 1: Photo Post to Feed */
        <form
          onSubmit={handleSubmitPhotoPost}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 flex flex-col gap-4"
        >
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-base sm:text-lg font-semibold text-slate-900">
                ছবি পোস্ট করুন (পোস্ট ফিড)
              </h2>
              <span className="text-xs text-slate-500 truncate">
                {activeName}
              </span>
            </div>

            <textarea
              value={postCaption}
              onChange={(e) => {
                setPostCaption(e.target.value);
                if (postFeedback) setPostFeedback(null);
              }}
              placeholder="ছবির ক্যাপশন লিখুন (ঐচ্ছিক)..."
              rows={2}
              maxLength={1000}
              className="w-full rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white px-4 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-slate-900/15 focus:border-slate-400 resize-y"
            />

            <input
              ref={postFileInputRef}
              type="file"
              accept="image/*"
              disabled={isProcessingPostImage || isPublishingPost}
              onChange={(e) => void handlePostImageFile(e.target.files?.[0])}
              className="hidden"
              aria-label="পোস্টের ছবি নির্বাচন করুন"
            />

            {postImageDataUrl ? (
              <div className="relative rounded-xl overflow-hidden border border-slate-200 bg-slate-50">
                <img
                  src={postImageDataUrl}
                  alt="নির্বাচিত ছবি"
                  className="w-full max-h-80 object-contain mx-auto block"
                />
                <button
                  type="button"
                  onClick={() => setPostImageDataUrl('')}
                  aria-label="ছবি সরান"
                  className="absolute top-2.5 right-2.5 w-9 h-9 rounded-lg bg-white/95 hover:bg-white text-slate-700 hover:text-red-600 shadow-sm border border-slate-200 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsPostDragging(true);
                }}
                onDragLeave={() => setIsPostDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsPostDragging(false);
                  void handlePostImageFile(e.dataTransfer.files?.[0]);
                }}
                onClick={() =>
                  !isProcessingPostImage && postFileInputRef.current?.click()
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (
                    (e.key === 'Enter' || e.key === ' ') &&
                    !isProcessingPostImage
                  ) {
                    e.preventDefault();
                    postFileInputRef.current?.click();
                  }
                }}
                className={`border-2 border-dashed rounded-xl p-6 flex flex-col items-center justify-center text-center gap-2 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                  isPostDragging
                    ? 'border-slate-900 bg-slate-50'
                    : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50/70'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                  <ImagePlus className="w-5 h-5" aria-hidden="true" />
                </div>
                <p className="text-sm font-semibold text-slate-900">
                  {isProcessingPostImage
                    ? 'ছবি প্রস্তুত হচ্ছে...'
                    : 'পোস্টের ছবি নির্বাচন করুন'}
                </p>
              </div>
            )}

            {postFeedback && (
              <div
                role="status"
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium ${
                  postFeedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {postFeedback.type === 'success' && (
                  <CheckCircle2
                    className="w-4 h-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                )}
                <span>{postFeedback.message}</span>
              </div>
            )}

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={
                  (!postImageDataUrl && !postCaption.trim()) ||
                  isProcessingPostImage ||
                  isPublishingPost
                }
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>
                  {isPublishingPost ? 'পোস্ট হচ্ছে...' : 'ছবি পোস্ট করুন'}
                </span>
              </button>
            </div>

            {photoPosts.length > 0 && (
              <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
                <p className="text-xs font-semibold text-slate-500">
                  প্রকাশিত ছবি পোস্ট ({toBengaliDigits(photoPosts.length)})
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                  {photoPosts.slice(0, 9).map((post) => (
                    <div
                      key={post.id}
                      className="relative bg-slate-50 border border-slate-200 rounded-xl overflow-hidden flex flex-col"
                    >
                      {post.imageDataUrl ? (
                        <img
                          src={post.imageDataUrl}
                          alt={post.caption || 'ছবি পোস্ট'}
                          className="w-full h-32 object-cover bg-slate-100"
                        />
                      ) : (
                        <div className="w-full h-32 bg-slate-100 flex items-center justify-center px-3 text-center text-xs text-slate-600 line-clamp-3">
                          {post.caption}
                        </div>
                      )}
                      {post.caption && post.imageDataUrl && (
                        <p className="px-2.5 py-2 text-xs text-slate-700 line-clamp-2">
                          {post.caption}
                        </p>
                      )}
                      <button
                        type="button"
                        onClick={() => void onDeletePost(post.id)}
                        aria-label="পোস্ট মুছুন"
                        className="absolute top-2 right-2 w-8 h-8 rounded-lg bg-white/90 hover:bg-white text-slate-700 hover:text-red-600 shadow-sm border border-slate-200 flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
        </form>
      ) : uploadTab === 'banner' ? (
        /* Option 3: Home Banner Gallery Upload */
        <div className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 flex flex-col gap-5">
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            হোম ব্যানার গ্যালারি
          </h2>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              onClick={() => !isProcessing && fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if ((e.key === 'Enter' || e.key === ' ') && !isProcessing) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              className={`border-2 border-dashed rounded-xl p-7 flex flex-col items-center justify-center text-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
                isDragging
                  ? 'border-slate-900 bg-slate-50'
                  : 'border-slate-300 hover:border-slate-400 hover:bg-slate-50/70'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                multiple
                disabled={isProcessing}
                onChange={handleInputChange}
                className="hidden"
                aria-label="গ্যালারি ছবি নির্বাচন করুন"
              />

              <div className="w-11 h-11 rounded-xl bg-slate-900 text-white flex items-center justify-center">
                <Upload className="w-5 h-5" aria-hidden="true" />
              </div>

              <div className="flex flex-col gap-1">
                <p className="text-sm font-semibold text-slate-900">
                  {isProcessing
                    ? 'আপলোড হচ্ছে...'
                    : 'গ্যালারির জন্য ছবি নির্বাচন করুন'}
                </p>
                <p className="text-xs text-slate-500 tabular-nums">
                  ১২০০ × ৮০০ (৩:২)
                </p>
              </div>
            </div>

            {feedback && (
              <div
                role="status"
                className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium ${
                  feedback.type === 'success'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-red-50 border-red-200 text-red-900'
                }`}
              >
                {feedback.type === 'success' && (
                  <CheckCircle2
                    className="w-4 h-4 shrink-0 text-emerald-700"
                    aria-hidden="true"
                  />
                )}
                <span>{feedback.message}</span>
              </div>
            )}

            {images.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 pt-2 border-t border-slate-100">
                {images.map((image, index) => (
                  <div
                    key={image.id}
                    className="relative bg-slate-50 border border-slate-200 rounded-xl overflow-hidden"
                  >
                    <div className="aspect-[3/2] w-full overflow-hidden bg-slate-100">
                      <img
                        src={image.dataUrl}
                        alt={image.name || `ছবি ${index + 1}`}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => void onRemoveImage(image.id)}
                      aria-label="মুছুন"
                      className="absolute top-2 right-2 w-9 h-9 rounded-lg bg-white/90 hover:bg-white text-slate-700 hover:text-red-600 shadow-sm border border-slate-200/80 flex items-center justify-center transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            )}
        </div>
      ) : (
        /* Option 2: Bulk Video Post (Empty Box: URL on top, [Caption] below) */
        <form
          onSubmit={handlePublishBulkVideos}
          className="bg-white border border-slate-200 rounded-2xl p-5 sm:p-7 flex flex-col gap-5"
        >
          <div className="flex flex-col gap-1">
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              ভিডিও পোস্ট করুন
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              উপরের লাইনে ভিডিওর লিংক এবং নিচের লাইনে{' '}
              <span className="font-semibold text-slate-900">[ক্যাপশন]</span>{' '}
              লিখে একসাথে এক বা একাধিক ভিডিও পোস্ট করুন।
            </p>
          </div>

          <textarea
            value={videoBulkText}
            onChange={(e) => {
              setVideoBulkText(e.target.value);
              if (videoFeedback) setVideoFeedback(null);
            }}
            disabled={isPublishingVideos}
            rows={8}
            placeholder={
              'https://www.youtube.com/watch?v=...\n[এখানে ভিডিওর ক্যাপশন লিখুন]\nhttps://www.youtube.com/watch?v=...\n[দ্বিতীয় ভিডিওর ক্যাপশন লিখুন]'
            }
            aria-label="ভিডিও লিংক এবং ক্যাপশন বক্স"
            className="w-full rounded-xl border border-slate-200 bg-slate-50/60 focus:bg-white px-4 py-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-rose-600/20 focus:border-rose-400 leading-relaxed resize-y"
          />

          {parsedBulkVideos.invalidLines.length > 0 && (
            <div className="flex items-start gap-2.5 px-4 py-3 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 text-xs sm:text-sm">
              <AlertCircle
                className="w-4 h-4 shrink-0 mt-0.5 text-amber-700"
                aria-hidden="true"
              />
              <div className="flex flex-col gap-1 min-w-0">
                <span className="font-semibold">
                  কিছু লাইন সঠিক ভিডিও লিংক হিসেবে চেনা যায়নি:
                </span>
                <span className="truncate text-amber-800">
                  {parsedBulkVideos.invalidLines.slice(0, 3).join(', ')}
                </span>
              </div>
            </div>
          )}

          {parsedBulkVideos.items.length > 0 && (
            <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-800">
                  শনাক্তকৃত ভিডিও ({toBengaliDigits(parsedBulkVideos.items.length)}টি)
                </span>
                <button
                  type="button"
                  onClick={() => setVideoBulkText('')}
                  disabled={isPublishingVideos}
                  className="text-xs font-semibold text-slate-500 hover:text-slate-900 cursor-pointer disabled:opacity-50"
                >
                  বক্স খালি করুন
                </button>
              </div>

              <div className="flex flex-col gap-2.5 max-h-80 overflow-y-auto pr-0.5">
                {parsedBulkVideos.items.map((item, idx) => (
                  <div
                    key={`${item.videoId}-${idx}`}
                    className="flex items-center gap-3 bg-white border border-slate-200/90 rounded-xl p-2.5"
                  >
                    <img
                      src={item.thumbnailUrl}
                      alt={item.caption || `ভিডিও ${idx + 1}`}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-lg object-cover bg-slate-900 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 break-words">
                        {toBengaliDigits(idx + 1)}.{' '}
                        {item.caption || 'ক্যাপশন ছাড়া ভিডিও'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {item.canonicalUrl}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {videoFeedback && (
            <div
              role="status"
              className={`flex items-center gap-2.5 px-4 py-3 rounded-xl border text-sm font-medium ${
                videoFeedback.type === 'success'
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  : 'bg-red-50 border-red-200 text-red-900'
              }`}
            >
              {videoFeedback.type === 'success' && (
                <CheckCircle2
                  className="w-4 h-4 shrink-0 text-emerald-700"
                  aria-hidden="true"
                />
              )}
              <span>{videoFeedback.message}</span>
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5">
            {videoBulkText.trim() && !isPublishingVideos && (
              <button
                type="button"
                onClick={() => {
                  setVideoBulkText('');
                  setVideoFeedback(null);
                }}
                className="min-h-[44px] px-4 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap"
              >
                মুছুন
              </button>
            )}
            <button
              type="submit"
              disabled={parsedBulkVideos.items.length === 0 || isPublishingVideos}
              className="inline-flex items-center justify-center gap-2 min-h-[44px] px-5 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-500 disabled:bg-slate-300 text-white text-sm font-semibold transition-colors cursor-pointer disabled:cursor-not-allowed whitespace-nowrap"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {isPublishingVideos && videoUploadProgress
                  ? `পোস্ট হচ্ছে (${toBengaliDigits(videoUploadProgress.done)}/${toBengaliDigits(videoUploadProgress.total)})...`
                  : parsedBulkVideos.items.length > 0
                    ? `ভিডিও পোস্ট করুন (${toBengaliDigits(parsedBulkVideos.items.length)}টি)`
                    : 'ভিডিও পোস্ট করুন'}
              </span>
            </button>
          </div>

          {videoPosts.length > 0 && (
            <div className="pt-4 border-t border-slate-100 flex flex-col gap-3">
              <p className="text-xs font-semibold text-slate-500">
                প্রকাশিত ভিডিও ({toBengaliDigits(videoPosts.length)}টি)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {videoPosts.slice(0, 12).map((video) => (
                  <div
                    key={video.id}
                    className="flex items-center gap-3 bg-slate-50 border border-slate-200 rounded-xl p-2.5"
                  >
                    <img
                      src={`https://i.ytimg.com/vi/${video.youtubeVideoId}/hqdefault.jpg`}
                      alt={video.title || 'ভিডিও'}
                      referrerPolicy="no-referrer"
                      className="w-20 h-14 rounded-lg object-cover bg-slate-900 shrink-0"
                    />
                    <div className="flex-1 min-w-0">
                      <p className="text-xs sm:text-sm font-semibold text-slate-900 line-clamp-2 break-words">
                        {video.title || 'শিরোনামহীন ভিডিও'}
                      </p>
                      <p className="text-[11px] text-slate-500 truncate mt-0.5">
                        {video.authorName}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => void onDeleteVideo(video.id)}
                      aria-label="ভিডিও মুছুন"
                      className="w-9 h-9 rounded-lg bg-white hover:bg-red-50 text-slate-600 hover:text-red-600 border border-slate-200 flex items-center justify-center shrink-0 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </form>
      )}
    </section>
  );
}
