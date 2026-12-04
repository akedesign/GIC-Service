export async function upload(pathname, file, options = {}) {
  const endpoint = options.handleUploadUrl || '/api/upload';
  const auth = await fetch(endpoint, {
    method: 'POST',
    credentials: 'same-origin',
    cache: 'no-store',
    headers: {'Content-Type': 'application/json', ...(options.headers || {})},
    body: JSON.stringify({pathname})
  });
  const meta = await auth.json().catch(() => ({}));
  if (!auth.ok || !meta.url) {
    throw new Error(meta.error || 'ไม่สามารถขอสิทธิ์อัปโหลดไฟล์ได้');
  }
  const put = await fetch(meta.url, {
    method: meta.method || 'PUT',
    headers: meta.headers || {},
    body: file
  });
  if (!put.ok) {
    throw new Error(`อัปโหลดไฟล์ไปยัง Cloudflare R2 ไม่สำเร็จ (${put.status})`);
  }
  return {pathname};
}
if (typeof window !== 'undefined') window.GicBlobUpload = upload;
