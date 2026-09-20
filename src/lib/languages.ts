/**
 * ISO 639-1 language codes for the specialist language picker.
 * Covers widely spoken languages plus EU, Baltic, Caucasus, and CIS locales.
 */

export interface Language {
  code: string;
  label: string;
  short: string;
}

export const LANGUAGES: Language[] = [
  { code: "af", label: "Afrikaans", short: "AF" },
  { code: "sq", label: "Albanian", short: "SQ" },
  { code: "am", label: "Amharic", short: "AM" },
  { code: "ar", label: "Arabic", short: "AR" },
  { code: "hy", label: "Armenian", short: "HY" },
  { code: "az", label: "Azerbaijani", short: "AZ" },
  { code: "eu", label: "Basque", short: "EU" },
  { code: "be", label: "Belarusian", short: "BE" },
  { code: "bn", label: "Bengali", short: "BN" },
  { code: "bs", label: "Bosnian", short: "BS" },
  { code: "bg", label: "Bulgarian", short: "BG" },
  { code: "my", label: "Burmese", short: "MY" },
  { code: "ca", label: "Catalan", short: "CA" },
  { code: "zh", label: "Chinese", short: "ZH" },
  { code: "hr", label: "Croatian", short: "HR" },
  { code: "cs", label: "Czech", short: "CS" },
  { code: "da", label: "Danish", short: "DA" },
  { code: "nl", label: "Dutch", short: "NL" },
  { code: "en", label: "English", short: "EN" },
  { code: "et", label: "Estonian", short: "ET" },
  { code: "fi", label: "Finnish", short: "FI" },
  { code: "fr", label: "French", short: "FR" },
  { code: "gl", label: "Galician", short: "GL" },
  { code: "ka", label: "Georgian", short: "KA" },
  { code: "de", label: "German", short: "DE" },
  { code: "el", label: "Greek", short: "EL" },
  { code: "gu", label: "Gujarati", short: "GU" },
  { code: "ha", label: "Hausa", short: "HA" },
  { code: "he", label: "Hebrew", short: "HE" },
  { code: "hi", label: "Hindi", short: "HI" },
  { code: "hu", label: "Hungarian", short: "HU" },
  { code: "is", label: "Icelandic", short: "IS" },
  { code: "ig", label: "Igbo", short: "IG" },
  { code: "id", label: "Indonesian", short: "ID" },
  { code: "ga", label: "Irish", short: "GA" },
  { code: "it", label: "Italian", short: "IT" },
  { code: "ja", label: "Japanese", short: "JA" },
  { code: "kn", label: "Kannada", short: "KN" },
  { code: "kk", label: "Kazakh", short: "KK" },
  { code: "km", label: "Khmer", short: "KM" },
  { code: "ko", label: "Korean", short: "KO" },
  { code: "ku", label: "Kurdish", short: "KU" },
  { code: "ky", label: "Kyrgyz", short: "KY" },
  { code: "lo", label: "Lao", short: "LO" },
  { code: "lv", label: "Latvian", short: "LV" },
  { code: "lt", label: "Lithuanian", short: "LT" },
  { code: "lb", label: "Luxembourgish", short: "LB" },
  { code: "mk", label: "Macedonian", short: "MK" },
  { code: "ms", label: "Malay", short: "MS" },
  { code: "ml", label: "Malayalam", short: "ML" },
  { code: "mt", label: "Maltese", short: "MT" },
  { code: "mr", label: "Marathi", short: "MR" },
  { code: "mn", label: "Mongolian", short: "MN" },
  { code: "ne", label: "Nepali", short: "NE" },
  { code: "no", label: "Norwegian", short: "NO" },
  { code: "ps", label: "Pashto", short: "PS" },
  { code: "fa", label: "Persian", short: "FA" },
  { code: "pl", label: "Polish", short: "PL" },
  { code: "pt", label: "Portuguese", short: "PT" },
  { code: "pa", label: "Punjabi", short: "PA" },
  { code: "ro", label: "Romanian", short: "RO" },
  { code: "ru", label: "Russian", short: "RU" },
  { code: "sr", label: "Serbian", short: "SR" },
  { code: "si", label: "Sinhala", short: "SI" },
  { code: "sk", label: "Slovak", short: "SK" },
  { code: "sl", label: "Slovenian", short: "SL" },
  { code: "so", label: "Somali", short: "SO" },
  { code: "es", label: "Spanish", short: "ES" },
  { code: "sw", label: "Swahili", short: "SW" },
  { code: "sv", label: "Swedish", short: "SV" },
  { code: "tl", label: "Tagalog", short: "TL" },
  { code: "tg", label: "Tajik", short: "TG" },
  { code: "ta", label: "Tamil", short: "TA" },
  { code: "tt", label: "Tatar", short: "TT" },
  { code: "te", label: "Telugu", short: "TE" },
  { code: "th", label: "Thai", short: "TH" },
  { code: "tr", label: "Turkish", short: "TR" },
  { code: "tk", label: "Turkmen", short: "TK" },
  { code: "uk", label: "Ukrainian", short: "UK" },
  { code: "ur", label: "Urdu", short: "UR" },
  { code: "uz", label: "Uzbek", short: "UZ" },
  { code: "vi", label: "Vietnamese", short: "VI" },
  { code: "cy", label: "Welsh", short: "CY" },
  { code: "yo", label: "Yoruba", short: "YO" },
  { code: "zu", label: "Zulu", short: "ZU" },
];

export function getLanguageName(code: string): string {
  const match = LANGUAGES.find((l) => l.code === code.toLowerCase());
  return match?.label ?? code.toUpperCase();
}

export function getLanguageShort(code: string): string {
  const match = LANGUAGES.find((l) => l.code === code.toLowerCase());
  return match?.short ?? code.toUpperCase();
}
