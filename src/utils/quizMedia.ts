export const MAX_QUESTION_IMAGE_CHARS = 155000;
export const MAX_OPTION_IMAGE_CHARS = 105000;
export const MAX_QUESTION_AUDIO_CHARS = 105000;
export const MAX_OPTION_AUDIO_CHARS = 80000;

function renderScaledJpeg(
  img: HTMLImageElement,
  maxDim: number,
  maxChars: number
): string | null {
  let width = img.naturalWidth;
  let height = img.naturalHeight;

  if (width > maxDim || height > maxDim) {
    if (width >= height) {
      height = Math.round((height * maxDim) / width);
      width = maxDim;
    } else {
      width = Math.round((width * maxDim) / height);
      height = maxDim;
    }
  }

  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, width);
  canvas.height = Math.max(1, height);

  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

  let quality = 0.8;
  let dataUrl = canvas.toDataURL('image/jpeg', quality);
  while (dataUrl.length > maxChars && quality > 0.35) {
    quality -= 0.1;
    dataUrl = canvas.toDataURL('image/jpeg', quality);
  }

  if (dataUrl.length <= maxChars) {
    return dataUrl;
  }
  return null;
}

export function compressQuizImage(
  file: File,
  maxDim: number,
  maxChars: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const firstTry = renderScaledJpeg(img, maxDim, maxChars);
        if (firstTry) {
          URL.revokeObjectURL(objectUrl);
          resolve(firstTry);
          return;
        }

        const secondTry = renderScaledJpeg(
          img,
          Math.round(maxDim * 0.7),
          maxChars
        );
        URL.revokeObjectURL(objectUrl);
        if (secondTry) {
          resolve(secondTry);
        } else {
          reject(
            new Error('ছবির আকার অনেক বড়। আরও ছোট ছবি নির্বাচন করুন।')
          );
        }
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('সঠিক ইমেজ ফাইল নির্বাচন করুন।'));
    };

    img.src = objectUrl;
  });
}

export function encodeQuizAudioBlob(
  blob: Blob,
  maxChars: number
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        if (reader.result.length > maxChars) {
          reject(
            new Error(
              'অডিও ফাইলটি অনেক বড়। অনুগ্রহ করে ছোট উচ্চারণ (৫-১০ সেকেন্ড) রেকর্ড করুন।'
            )
          );
          return;
        }
        resolve(reader.result);
      } else {
        reject(new Error('অডিও প্রক্রিয়াকরণ করা যায়নি।'));
      }
    };
    reader.onerror = () => reject(new Error('অডিও পড়া যায়নি।'));
    reader.readAsDataURL(blob);
  });
}

export function pickQuizAudioMimeType(): string {
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  if (typeof MediaRecorder === 'undefined') return '';
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) {
      return type;
    }
  }
  return '';
}
