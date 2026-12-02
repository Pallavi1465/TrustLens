import { ApiError } from '../middleware/errorHandler.js';

const MAX_URL_LENGTH = 2048;

// Accepts "example.com" or "https://example.com/path" and returns a normalized URL object.
export function parseUserUrl(raw) {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ApiError(400, 'Please enter a website URL.');
  }
  let value = raw.trim();
  if (value.length > MAX_URL_LENGTH) {
    throw new ApiError(400, 'URL is too long.');
  }
  // Remove control characters and spaces that may be pasted by mistake
  // eslint-disable-next-line no-control-regex
  value = value.replace(/[\u0000-\u001F\u007F\s]/g, '');

  if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(value)) {
    value = 'http://' + value;
  }

  let url;
  try {
    url = new URL(value);
  } catch {
    throw new ApiError(400, 'That does not look like a valid URL. Example: https://example.com');
  }
  if (!['http:', 'https:'].includes(url.protocol)) {
    throw new ApiError(400, 'Only http:// and https:// URLs can be analyzed.');
  }
  if (!url.hostname || (!url.hostname.includes('.') && url.hostname !== 'localhost' && !url.hostname.includes(':'))) {
    throw new ApiError(400, 'Please include a full domain name, e.g. example.com');
  }
  return url;
}

// Keep user supplied text reasonable in size and strip control characters
export function cleanText(raw, maxLength, fieldName = 'Text') {
  if (typeof raw !== 'string' || !raw.trim()) {
    throw new ApiError(400, `${fieldName} is required.`);
  }
  // eslint-disable-next-line no-control-regex
  const text = raw.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (text.length > maxLength) {
    throw new ApiError(400, `${fieldName} is too long (max ${maxLength} characters).`);
  }
  return text;
}
