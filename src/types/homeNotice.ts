export interface HomeNoticeConfig {
  enabled: boolean;
  title: string;
  subtitle: string;
  bannerText: string;
  body: string;
  /** Asia/Dhaka local datetime string `YYYY-MM-DDTHH:mm`, or empty for immediate start. */
  startAt: string;
  /** Asia/Dhaka local datetime string `YYYY-MM-DDTHH:mm`, or empty for no end limit. */
  endAt: string;
}

export const HOME_NOTICE_TITLE_MAX_LEN = 120;
export const HOME_NOTICE_SUBTITLE_MAX_LEN = 160;
export const HOME_NOTICE_BANNER_MAX_LEN = 160;
export const HOME_NOTICE_BODY_MAX_LEN = 3000;
export const HOME_NOTICE_DATETIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;

const DEFAULT_BOOK_NOTICE_BODY = `কুড়িঘর শিশু একাডেমীর সকল শিক্ষার্থী ও সম্মানিত অভিভাবকদের অবগতির জন্য জানানো যাচ্ছে যে, ২০২৭ শিক্ষাবর্ষের নতুন পাঠ্যবই বিতরণ কার্যক্রম আগামী ২৪ ডিসেম্বর ২০২৬, রোজ বৃহস্পতিবার অনুষ্ঠিত হবে।

এ উপলক্ষে বিদ্যালয়ের প্লে শ্রেণি থেকে পঞ্চম শ্রেণি পর্যন্ত সকল শিক্ষার্থীর জন্য নতুন শিক্ষাবর্ষের পাঠ্যবই বিতরণের ব্যবস্থা করা হয়েছে।

বই বিতরণের তথ্য:
• প্রতিষ্ঠানের নাম: কুড়িঘর শিশু একাডেমী
• শিক্ষাবর্ষ: ২০২৭
• বই বিতরণের তারিখ: ২৪ ডিসেম্বর ২০২৬
• বার: বৃহস্পতিবার
• শ্রেণি: প্লে, নার্সারি, প্রথম, দ্বিতীয়, তৃতীয়, চতুর্থ ও পঞ্চম শ্রেণি।
• বিতরণের স্থান: বিদ্যালয় প্রাঙ্গণ।

বই বিতরণ সম্পর্কে:
নতুন শিক্ষাবর্ষে শিক্ষার্থীদের পাঠদান কার্যক্রম সুন্দরভাবে শুরু করার লক্ষ্যে এই বই বিতরণ কার্যক্রমের আয়োজন করা হয়েছে। শিক্ষার্থীরা নিজ নিজ শ্রেণির নির্ধারিত পাঠ্যবই সংগ্রহ করতে পারবে।

অভিভাবকদের প্রতি বিশেষ অনুরোধ:
১. নির্ধারিত তারিখে শিক্ষার্থীর বই সংগ্রহ নিশ্চিত করুন।
২. বই সংগ্রহের সময় শিক্ষার্থীর শ্রেণি সম্পর্কে নিশ্চিত থাকুন।
৩. বই পাওয়ার পর সব বই ঠিকভাবে বুঝে নিন।
৪. নতুন বইগুলো যত্নসহকারে সংরক্ষণ করুন এবং মলাট লাগানোর ব্যবস্থা করুন।

নতুন বছরের প্রত্যাশা:
নতুন বইয়ের ঘ্রাণে শুরু হোক নতুন স্বপ্নের পথচলা। প্রতিটি শিশু জ্ঞানের আলোয় আলোকিত হোক, এগিয়ে যাক সুন্দর ভবিষ্যতের পথে—এই আমাদের প্রত্যাশা।

সকল শিক্ষার্থী ও অভিভাবকদের আন্তরিক সহযোগিতা কামনা করছি।

ধন্যবাদান্তে,
কর্তৃপক্ষ
কুড়িঘর শিশু একাডেমী
কুড়িঘর, নবীনগর, ব্রাহ্মণবাড়িয়া।`;

export const DEFAULT_HOME_NOTICE_CONFIG: HomeNoticeConfig = {
  enabled: true,
  title: 'নতুন বই বিতরণ ২০২৭',
  subtitle: 'কুড়িঘর শিশু একাডেমী · নতুন শিক্ষাবর্ষ, নতুন বই, নতুন উদ্যমে যাত্রা।',
  bannerText: 'নতুন বই বিতরণ ২০২৭ · ২৪ ডিসেম্বর ২০২৬',
  body: DEFAULT_BOOK_NOTICE_BODY,
  startAt: '',
  endAt: '2026-12-24T23:59',
};

export function getDhakaDateTimeKey(date: Date = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Dhaka',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(date);
    const read = (type: string) =>
      parts.find((p) => p.type === type)?.value ?? '';
    const hourRaw = read('hour');
    const hour = hourRaw === '24' ? '00' : hourRaw;
    return `${read('year')}-${read('month')}-${read('day')}T${hour}:${read('minute')}`;
  } catch {
    return date.toISOString().slice(0, 16);
  }
}

function sanitizeDateTimeValue(value: unknown): string {
  if (typeof value !== 'string') return '';
  const trimmed = value.trim();
  if (!trimmed) return '';
  if (HOME_NOTICE_DATETIME_PATTERN.test(trimmed)) return trimmed;
  // Support legacy YYYY-MM-DD values cleanly
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) {
    return `${trimmed}T23:59`;
  }
  return '';
}

export function sanitizeHomeNoticeConfig(
  input: Partial<HomeNoticeConfig>
): HomeNoticeConfig {
  const title =
    typeof input.title === 'string' && input.title.trim()
      ? input.title.trim().slice(0, HOME_NOTICE_TITLE_MAX_LEN)
      : DEFAULT_HOME_NOTICE_CONFIG.title;

  const subtitle =
    typeof input.subtitle === 'string'
      ? input.subtitle.trim().slice(0, HOME_NOTICE_SUBTITLE_MAX_LEN)
      : '';

  const bannerText =
    typeof input.bannerText === 'string' && input.bannerText.trim()
      ? input.bannerText.trim().slice(0, HOME_NOTICE_BANNER_MAX_LEN)
      : title.slice(0, HOME_NOTICE_BANNER_MAX_LEN);

  const body =
    typeof input.body === 'string' && input.body.trim()
      ? input.body.trim().slice(0, HOME_NOTICE_BODY_MAX_LEN)
      : DEFAULT_HOME_NOTICE_CONFIG.body;

  return {
    enabled: Boolean(input.enabled),
    title,
    subtitle,
    bannerText,
    body,
    startAt: sanitizeDateTimeValue(input.startAt),
    endAt: sanitizeDateTimeValue(input.endAt),
  };
}

export type HomeNoticeScheduleStatus =
  | 'active'
  | 'scheduled'
  | 'expired'
  | 'disabled';

export function getHomeNoticeScheduleStatus(
  config: HomeNoticeConfig,
  nowDhakaKey: string = getDhakaDateTimeKey()
): HomeNoticeScheduleStatus {
  if (!config.enabled || !config.title.trim() || !config.body.trim()) {
    return 'disabled';
  }
  if (config.startAt && nowDhakaKey < config.startAt) {
    return 'scheduled';
  }
  if (config.endAt && nowDhakaKey > config.endAt) {
    return 'expired';
  }
  return 'active';
}

export function isHomeNoticeActive(
  config: HomeNoticeConfig,
  nowDhakaKey: string = getDhakaDateTimeKey()
): boolean {
  return getHomeNoticeScheduleStatus(config, nowDhakaKey) === 'active';
}

export function formatDhakaDateTimeLabel(value: string): string {
  if (!HOME_NOTICE_DATETIME_PATTERN.test(value)) return '';
  try {
    const dt = new Date(`${value}:00+06:00`);
    if (Number.isNaN(dt.getTime())) return value;
    return new Intl.DateTimeFormat('bn-BD', {
      timeZone: 'Asia/Dhaka',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
    }).format(dt);
  } catch {
    return value;
  }
}
