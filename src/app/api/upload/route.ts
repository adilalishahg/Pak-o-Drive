import { randomBytes } from 'node:crypto';
import { writeFile, mkdir } from 'node:fs/promises';
import * as path from 'node:path';
import { NextResponse } from 'next/server';
import { v2 as cloudinary } from 'cloudinary';
import { isAdminAuthenticated } from '@/lib/adminAuth';
import { detectMediaSignature } from '@/lib/security';
import { checkRateLimit } from '@/lib/rateLimiter';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const MAX_IMAGE_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_VIDEO_BYTES = 25 * 1024 * 1024; // 25 MB
const IMAGE_UPLOAD_TIMEOUT_MS = 25_000;
const VIDEO_UPLOAD_TIMEOUT_MS = 55_000;

const ALLOWED_IMAGE_EXTS = new Set(['.jpg', '.jpeg', '.png', '.webp', '.avif', '.gif']);
const ALLOWED_VIDEO_EXTS = new Set(['.mp4', '.webm', '.mov']);
const IMAGE_SIGS = new Set(['jpeg', 'png', 'webp', 'gif', 'avif']);
const VIDEO_SIGS = new Set(['mp4', 'webm']);

function getCloudinaryCredentials() {
  const cloudName = (process.env.CLOUDINARY_CLOUD_NAME || '').trim();
  const apiKey = (process.env.CLOUDINARY_API_KEY || '').trim();
  const apiSecret = (process.env.CLOUDINARY_API_SECRET || '').trim();
  if (!cloudName || !apiKey || !apiSecret) return null;
  return { cloudName, apiKey, apiSecret };
}

function isReadOnlyProductionRuntime(): boolean {
  return (
    process.env.NODE_ENV === 'production' ||
    Boolean(process.env.APPWRITE_SITE_ID) ||
    Boolean(process.env.APPWRITE_FUNCTION_ID) ||
    process.env.READ_ONLY_FS === '1'
  );
}

/**
 * Maps Cloudinary errors to safe, actionable HTTP status + messages
 * WITHOUT ever exposing credentials, signatures, or internal stack traces.
 */
function classifyCloudinaryError(err: unknown): { status: number; code: string; message: string } {
  const e = err as { http_code?: number; error?: { http_code?: number; message?: string }; message?: string; name?: string };
  const httpCode = e?.http_code ?? e?.error?.http_code;
  const rawMsg = String(e?.error?.message || e?.message || '').toLowerCase();

  if (rawMsg.includes('timed out') || e?.name === 'TimeoutError') {
    return {
      status: 504,
      code: 'CLOUDINARY_TIMEOUT',
      message: 'Cloudinary upload timed out. Please retry with a smaller file or better connection.',
    };
  }
  if (httpCode === 403 || rawMsg.includes('403') || rawMsg.includes('missing permissions') || rawMsg.includes('forbidden')) {
    return {
      status: 403,
      code: 'CLOUDINARY_FORBIDDEN',
      message: 'Cloudinary rejected the upload (HTTP 403): the configured API key is missing Upload permissions/role.',
    };
  }
  if (httpCode === 401 || rawMsg.includes('invalid cloud_name') || rawMsg.includes('cloud_name mismatch') || rawMsg.includes('invalid signature') || rawMsg.includes('invalid api key')) {
    return {
      status: 502,
      code: 'CLOUDINARY_AUTH_FAILED',
      message: 'Cloudinary authentication failed. Verify CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET match the same product environment.',
    };
  }
  if (httpCode === 400) {
    return {
      status: 400,
      code: 'CLOUDINARY_INVALID_FILE',
      message: 'Cloudinary rejected the media file as invalid or unsupported.',
    };
  }
  if (httpCode === 420 || httpCode === 429) {
    return {
      status: 429,
      code: 'CLOUDINARY_RATE_LIMITED',
      message: 'Cloudinary rate or quota limit reached. Please wait and try again.',
    };
  }
  return {
    status: 502,
    code: 'CLOUDINARY_UPLOAD_FAILED',
    message: 'Cloudinary upload failed. Please try again later.',
  };
}

export async function POST(request: Request) {
  try {
    // 1. Enforce server-verified Admin HttpOnly session cookie
    if (!(await isAdminAuthenticated())) {
      return NextResponse.json(
        { success: false, error: 'Unauthorized: Admin authentication session required.' },
        { status: 401 }
      );
    }

    // 2. Upload rate limiting (30 uploads / min per IP)
    const quota = checkRateLimit(request, { limit: 30, windowMs: 60_000, keyPrefix: 'admin_upload' });
    if (!quota.success) {
      return NextResponse.json(
        { success: false, error: 'Too many uploads. Please wait before retrying.' },
        { status: 429, headers: { 'Retry-After': String(quota.reset) } }
      );
    }

    let formData: FormData;
    try {
      formData = await request.formData();
    } catch {
      return NextResponse.json(
        { success: false, error: 'Invalid upload request. Expected multipart/form-data.' },
        { status: 400 }
      );
    }

    const file = formData.get('file') as File | null;
    if (!file) {
      return NextResponse.json({ success: false, error: 'No file uploaded.' }, { status: 400 });
    }

    // 3. Explicit extension allowlist (block SVG, HTML, scripts, executables)
    const rawExt = (path.extname(file.name || '') || '').toLowerCase();
    if (rawExt === '.svg' || file.type === 'image/svg+xml' || rawExt === '.html' || rawExt === '.htm') {
      return NextResponse.json(
        { success: false, error: 'SVG and HTML uploads are not permitted for security reasons.' },
        { status: 400 }
      );
    }

    const isAllowedImage = ALLOWED_IMAGE_EXTS.has(rawExt);
    const isAllowedVideo = ALLOWED_VIDEO_EXTS.has(rawExt);
    if (!isAllowedImage && !isAllowedVideo) {
      return NextResponse.json(
        { success: false, error: 'Unsupported file type. Allowed: JPG, PNG, WebP, AVIF, GIF, MP4, WebM, MOV.' },
        { status: 400 }
      );
    }

    // 4. Reject oversized files BEFORE reading into memory
    const maxBytes = isAllowedVideo ? MAX_VIDEO_BYTES : MAX_IMAGE_BYTES;
    if (!file.size || file.size > maxBytes) {
      return NextResponse.json(
        { success: false, error: `File size exceeds the ${isAllowedVideo ? '25 MB' : '5 MB'} limit.` },
        { status: 413 }
      );
    }

    const bytes = await file.arrayBuffer();
    const buffer = Buffer.from(bytes);

    // 5. Validate actual binary magic bytes (reject spoofed extensions/MIME types)
    const signature = detectMediaSignature(buffer);
    if (!signature) {
      return NextResponse.json(
        { success: false, error: 'Invalid or corrupted media file signature.' },
        { status: 400 }
      );
    }
    if (isAllowedImage && !IMAGE_SIGS.has(signature)) {
      return NextResponse.json(
        { success: false, error: 'File content does not match an allowed image format.' },
        { status: 400 }
      );
    }
    if (isAllowedVideo && !VIDEO_SIGS.has(signature)) {
      return NextResponse.json(
        { success: false, error: 'File content does not match an allowed video format.' },
        { status: 400 }
      );
    }

    const safeExt = signature === 'jpeg' ? '.jpg' : `.${signature}`;
    const sanitizedBase =
      path
        .basename(file.name, rawExt)
        .replace(/[^a-zA-Z0-9_-]/g, '_')
        .slice(0, 40) || 'media';
    const uniqueId = `${Date.now()}_${randomBytes(6).toString('hex')}_${sanitizedBase}`;
    const filename = `${uniqueId}${safeExt}`;

    const creds = getCloudinaryCredentials();
    const readOnlyProd = isReadOnlyProductionRuntime();

    // 6. Upload to Cloudinary (NEVER fall back to public/uploads in production / Appwrite SSR)
    if (creds) {
      cloudinary.config({
        cloud_name: creds.cloudName,
        api_key: creds.apiKey,
        api_secret: creds.apiSecret,
        secure: true,
      });

      const timeoutMs = isAllowedVideo ? VIDEO_UPLOAD_TIMEOUT_MS : IMAGE_UPLOAD_TIMEOUT_MS;
      const uploadOptions = isAllowedVideo
        ? {
          folder: 'electro_store',
          public_id: uniqueId,
          overwrite: true,
          resource_type: 'video' as const,
          timeout: timeoutMs,
        }
        : {
          folder: 'electro_store',
          public_id: uniqueId,
          overwrite: true,
          resource_type: 'image' as const,
          format: 'webp',
          timeout: timeoutMs,
          transformation: [
            { width: 1200, height: 1200, crop: 'limit', quality: 'auto:good', fetch_format: 'auto' },
          ],
        };

      try {
        const uploadResult = await new Promise<{ secure_url?: string }>((resolve, reject) => {
          let settled = false;
          const timer = setTimeout(() => {
            if (!settled) {
              settled = true;
              reject(new Error('Cloudinary upload timed out'));
            }
          }, timeoutMs);

          const stream = cloudinary.uploader.upload_stream(uploadOptions, (error, result) => {
            clearTimeout(timer);
            if (settled) return;
            settled = true;
            if (error) reject(error);
            else resolve(result || {});
          });

          stream.on('error', (streamErr) => {
            clearTimeout(timer);
            if (settled) return;
            settled = true;
            reject(streamErr);
          });

          stream.end(buffer);
        });

        if (uploadResult?.secure_url) {
          return NextResponse.json({ success: true, url: uploadResult.secure_url });
        }

        return NextResponse.json(
          {
            success: false,
            code: 'CLOUDINARY_EMPTY_RESPONSE',
            error: 'Cloudinary did not return a media URL.',
          },
          { status: 502 }
        );
      } catch (cloudErr) {
        const classified = classifyCloudinaryError(cloudErr);
        // Safe structured log (never prints API key, secret, or signature)
        console.error('[upload] Cloudinary upload failed:', {
          code: classified.code,
          status: classified.status,
          resourceType: isAllowedVideo ? 'video' : 'image',
          bytes: buffer.length,
        });

        if (readOnlyProd) {
          return NextResponse.json(
            { success: false, code: classified.code, error: classified.message },
            { status: classified.status }
          );
        }

        return NextResponse.json(
          { success: false, code: classified.code, error: classified.message },
          { status: classified.status }
        );
      }
    }

    if (readOnlyProd) {
      return NextResponse.json(
        {
          success: false,
          code: 'CLOUDINARY_NOT_CONFIGURED',
          error: 'Cloudinary credentials are not configured on the server.',
        },
        { status: 503 }
      );
    }

    // Development-only local disk fallback (strictly unreachable in production / Appwrite SSR)
    const uploadDir = path.join(process.cwd(), 'public', 'uploads');
    await mkdir(uploadDir, { recursive: true });
    await writeFile(path.join(uploadDir, filename), new Uint8Array(buffer));

    return NextResponse.json({ success: true, url: `/uploads/${filename}` });
  } catch (error) {
    console.error('[upload] Unexpected upload handler error:', error instanceof Error ? error.message : 'unknown');
    return NextResponse.json(
      { success: false, error: 'Upload request failed.' },
      { status: 500 }
    );
  }
}
