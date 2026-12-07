/**
 * Nén ảnh phía trình duyệt trước khi gửi lên Google Drive / lưu localStorage
 * giúp tải nhanh trên 4G và tránh vượt giới hạn dung lượng payload.
 */
export function compressImageFile(file, { maxDimension = 1200, quality = 0.78 } = {}) {
  return new Promise((resolve, reject) => {
    if (!file || !file.type?.startsWith('image/')) {
      reject(new Error('Vui lòng chọn tệp hình ảnh hợp lệ (JPG, PNG, WEBP...).'));
      return;
    }

    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Không thể đọc tệp hình ảnh.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Định dạng hình ảnh không được trình duyệt hỗ trợ.'));
      img.onload = () => {
        let { width, height } = img;
        if (width > maxDimension || height > maxDimension) {
          if (width >= height) {
            height = Math.round((height * maxDimension) / width);
            width = maxDimension;
          } else {
            width = Math.round((width * maxDimension) / height);
            height = maxDimension;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        const mimeType = 'image/jpeg';
        const dataUrl = canvas.toDataURL(mimeType, quality);
        const base64 = dataUrl.split(',')[1] || '';

        resolve({
          dataUrl,
          base64,
          mimeType,
          fileName: file.name || 'bill.jpg',
          width,
          height,
          approxSizeKB: Math.round((base64.length * 3) / 4 / 1024),
        });
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
