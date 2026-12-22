export interface AiHomeConfig {
  welcomeTitle: string;
  welcomeSubtitle: string;
  starterPrompts: string[];
}

export const AI_HOME_DEFAULT_PROMPTS: string[] = [
  'গণিতের ভগ্নাংশ সহজভাবে বুঝিয়ে দাও',
  'একটি সুন্দর বাংলা অনুচ্ছেদ লিখে দাও: আমাদের বিদ্যালয়',
  'ইংরেজিতে Tense মনে রাখার সহজ উপায় বলো',
  'বিজ্ঞানের ৩টি মজার ও শিক্ষণীয় তথ্য বলো',
];

export const DEFAULT_AI_HOME_CONFIG: AiHomeConfig = {
  welcomeTitle: 'কেমন সাহায্য করতে পারি?',
  welcomeSubtitle:
    'বাংলা, ইংরেজি, গণিত, বিজ্ঞান বা যেকোনো বিষয় নিয়ে সরাসরি প্রশ্ন করুন।',
  starterPrompts: [...AI_HOME_DEFAULT_PROMPTS],
};

export const AI_HOME_TITLE_MAX_LEN = 120;
export const AI_HOME_SUBTITLE_MAX_LEN = 300;
export const AI_HOME_PROMPT_MAX_LEN = 160;
export const AI_HOME_MAX_PROMPTS = 6;

export function sanitizeAiHomeConfig(input: Partial<AiHomeConfig>): AiHomeConfig {
  const cleanTitle =
    typeof input.welcomeTitle === 'string' && input.welcomeTitle.trim()
      ? input.welcomeTitle.trim().slice(0, AI_HOME_TITLE_MAX_LEN)
      : DEFAULT_AI_HOME_CONFIG.welcomeTitle;

  const cleanSubtitle =
    typeof input.welcomeSubtitle === 'string'
      ? input.welcomeSubtitle.trim().slice(0, AI_HOME_SUBTITLE_MAX_LEN)
      : DEFAULT_AI_HOME_CONFIG.welcomeSubtitle;

  const rawPrompts = Array.isArray(input.starterPrompts)
    ? input.starterPrompts
    : DEFAULT_AI_HOME_CONFIG.starterPrompts;

  const cleanPrompts = rawPrompts
    .map((p) => (typeof p === 'string' ? p.trim().slice(0, AI_HOME_PROMPT_MAX_LEN) : ''))
    .filter((p) => p.length > 0)
    .slice(0, AI_HOME_MAX_PROMPTS);

  return {
    welcomeTitle: cleanTitle,
    welcomeSubtitle: cleanSubtitle,
    starterPrompts: cleanPrompts,
  };
}
