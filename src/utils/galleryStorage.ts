export function processBannerImageFile(
  file: File,
  targetWidth = 1200,
  targetHeight = 800
): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();

    img.onload = () => {
      try {
        const srcW = img.naturalWidth;
        const srcH = img.naturalHeight;
        const targetRatio = targetWidth / targetHeight; // 3:2 = 1.5
        const srcRatio = srcW / srcH;

        let sx = 0;
        let sy = 0;
        let cropW = srcW;
        let cropH = srcH;

        if (srcRatio > targetRatio) {
          cropW = srcH * targetRatio;
          sx = (srcW - cropW) / 2;
        } else if (srcRatio < targetRatio) {
          cropH = srcW / targetRatio;
          sy = (srcH - cropH) / 2;
        }

        const canvas = document.createElement('canvas');
        canvas.width = targetWidth;
        canvas.height = targetHeight;

        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('ছবি প্রক্রিয়াকরণ সম্ভব হয়নি।'));
          return;
        }

        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetWidth, targetHeight);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, sx, sy, cropW, cropH, 0, 0, targetWidth, targetHeight);

        let quality = 0.8;
        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        while (dataUrl.length > 700000 && quality > 0.4) {
          quality -= 0.1;
          dataUrl = canvas.toDataURL('image/jpeg', quality);
        }

        if (dataUrl.length > 740000) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('ছবির আকার অনেক বড়। অনুগ্রহ করে ছোট ছবি নির্বাচন করুন।'));
          return;
        }

        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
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
