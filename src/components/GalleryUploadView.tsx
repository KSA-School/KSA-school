import { useRef, useState, type ChangeEvent, type DragEvent } from 'react';
import { CheckCircle2, Trash2, Upload } from 'lucide-react';
import type { GalleryImage } from '../types/gallery';
import { processBannerImageFile } from '../utils/galleryStorage';

interface GalleryUploadViewProps {
  images: GalleryImage[];
  onAddImages: (
    newImages: Array<{ id: string; name: string; dataUrl: string }>
  ) => Promise<void>;
  onRemoveImage: (id: string) => Promise<void>;
}

export default function GalleryUploadView({
  images,
  onAddImages,
  onRemoveImage,
}: GalleryUploadViewProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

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
      const processed: Array<{ id: string; name: string; dataUrl: string }> = [];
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
        message: 'ছবি যুক্ত হয়েছে।',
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

  return (
    <section
      aria-label="ছবি আপলোড"
      className="w-full max-w-4xl mx-auto px-4 sm:px-6 py-8 flex flex-col gap-6"
    >
      <h1 className="text-xl sm:text-2xl font-semibold text-slate-900">
        ছবি আপলোড
      </h1>

      <div className="bg-white border border-slate-200 rounded-2xl p-6 sm:p-8 flex flex-col gap-6">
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
          className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center gap-3 transition-colors cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-slate-900 ${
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
            aria-label="ছবি নির্বাচন করুন"
          />

          <div className="w-12 h-12 rounded-xl bg-slate-900 text-white flex items-center justify-center">
            <Upload className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="flex flex-col gap-1">
            <p className="text-base font-semibold text-slate-900">
              {isProcessing ? 'আপলোড হচ্ছে...' : 'ছবি নির্বাচন করুন'}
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
    </section>
  );
}
