import path from 'path';
import { skillNormalizer } from '../skills/skill-dictionary.js';
import { normalizeForSearch } from '../../common/utils/normalize-for-search.js';

export interface ParsedFields {
  fullName: string;
  email: string | null;
  phone: string | null;
  yearsOfExperience: number;
  skills: string[];
  education: string | null;
}

const SKILL_SECTION_HEADER_RE = /^(?:[ivx\d]+\.?\s*)?(?:kỹ\s+năng(?:\s+(?:chuyên\s+môn|nghề\s+nghiệp|cứng|mềm|cá\s+nhân|tin\s+học|ngoại\s+ngữ))?|năng\s+lực(?:\s+chuyên\s+môn)?|chuyên\s+môn|công\s+cụ(?:\s+(?:sử\s+dụng|làm\s+việc))?|(?:technical|hard|soft|core|key|professional)?\s*skills?|core\s+competencies|tools?(?:\s*(?:&|and)\s*technologies)?)\s*:?\s*$/iu;

const INLINE_SKILL_LINE_RE = /^(?:[-•·▪▸*+]?\s*)(?:kỹ\s+năng(?:\s+(?:chuyên\s+môn|nghề\s+nghiệp|cứng|mềm|cá\s+nhân))?|chuyên\s+môn|công\s+cụ|phần\s+mềm|(?:technical|hard|soft|core|key)?\s*skills?|tools?|software)\s*:\s*(.+)$/iu;

const STOP_SECTION_KEYWORDS_RE = /(?:^|[^\p{L}\p{N}])(?:kinh\s+nghiệm(?:\s+làm\s+việc)?|quá\s+trình\s+công\s+tác|work\s+experience|experience|employment(?:\s+history)?|học\s+vấn|trình\s+độ\s+học\s+vấn|bằng\s+cấp|education|dự\s+án(?:\s+(?:đã\s+tham\s+gia|tiêu\s+biểu))?|projects?|chứng\s+chỉ|certifications?|certificates?|hoạt\s+động|activities|giải\s+thưởng|awards?|mục\s+tiêu(?:\s+nghề\s+nghiệp)?|career\s+objective|objective|summary|profile|giới\s+thiệu(?:\s+bản\s+thân)?|sở\s+thích|hobbies|interests|người\s+tham\s+chiếu|references?|thông\s+tin\s+cá\s+nhân|personal\s+(?:info|information|details)|liên\s+hệ|contact(?:\s+info)?)(?:$|[^\p{L}\p{N}])/iu;

const CATEGORY_PREFIX_RE = /^(?:kỹ\s+năng(?:\s+(?:chuyên\s+môn|nghề\s+nghiệp|cứng|mềm|cá\s+nhân))?|chuyên\s+môn|nghiệp\s+vụ|công\s+cụ|phần\s+mềm|tin\s+học|ngoại\s+ngữ|ngôn\s+ngữ|other|others|khác|tools?|software|languages?|technical|professional|soft\s+skills?|hard\s+skills?|skills?)\s*:\s*/iu;

const PROFICIENCY_PREFIX_RE = /^(?:sử\s+dụng\s+thành\s+thạo|thành\s+thạo|nắm\s+vững|am\s+hiểu|có\s+kinh\s+nghiệm|kinh\s+nghiệm|khả\s+năng|kỹ\s+năng)\s+/iu;

const PROFICIENCY_SUFFIX_RE = /\s*(?:\((?:cơ\s+bản|trung\s+bình|khá|tốt|thành\s+thạo|nâng\s+cao|xuất\s+sắc|basic|intermediate|advanced|fluent|native|good)\)|\s+(?:cơ\s+bản|trung\s+bình|thành\s+thạo|nâng\s+cao|basic|intermediate|advanced|fluent|native))\s*$/iu;

const EDUCATION_OR_GOAL_TOKEN_RE = /^(?:đại\s+học|cao\s+đẳng|học\s+viện|trường|cử\s+nhân|kỹ\s+sư|thạc\s+sĩ|tiến\s+sĩ|tốt\s+nghiệp|chuyên\s+ngành|bằng\s+cấp|chứng\s+chỉ|university|college|bachelor|master|hướng\s+tới\s+vai\s+trò)(?:$|[^\p{L}\p{N}])/iu;

const STOP_SKILLS = new Set([
  'ky nang',
  'ky nang mem',
  'ky nang chuyen mon',
  'chuyen mon',
  'cong cu',
  'phan mem',
  'ngoai ngu',
  'tin hoc',
  'skill',
  'skills',
  'soft skills',
  'hard skills',
  'technical skills',
  'khac',
  'other',
  'others',
  'tot',
  'kha',
  'co ban',
  'nang cao',
  'thanh thao',
  'trung binh',
  'basic',
  'intermediate',
  'advanced',
  'fluent',
  'native',
  'none',
  'na',
  'n/a',
  'quan ly',
  'thoi gian',
  'ban',
  'gian',
  'kha nang',
]);

const MAX_EXTRACTED_SKILLS = 25;

export class FieldParser {
  parse(text: string, fileName: string): ParsedFields {
    const base = path.parse(path.basename(fileName)).name.replace(/[_-]+/g, ' ').replace(/^(cv|resume|curriculum vitae)\s*/i, '').trim();
    const email = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0]?.toLowerCase() ?? null;
    const phone = this.extractPhone(text);
    const fullName = base.length >= 3 && base.length <= 80 ? base : this.firstMeaningfulLine(text) || 'Ứng viên chưa rõ tên';
    // Chỉ nhận số 0–30 nằm cùng cụm “kinh nghiệm/experience” trong phạm vi 40 ký tự.
    const expMatch = text.match(/(?:kinh\s+nghiệm|experience)[^\n]{0,40}?(\d{1,2})\s*\+?\s*(?:năm|years?)(?!\w)|(?:\d{1,2})\s*\+?\s*(?:năm|years?)[^\n]{0,40}?(?:kinh\s+nghiệm|experience)/i);
    const years = expMatch ? Number(expMatch[1] ?? expMatch[0].match(/\d{1,2}/)?.[0] ?? 0) : 0;

    const detectedSkills = skillNormalizer.detect(text);
    const sectionSkills = this.extractSectionSkills(text, { fullName, email, phone });
    const skills = this.mergeSkills(detectedSkills, sectionSkills);

    return {
      fullName,
      email,
      phone,
      yearsOfExperience: years <= 30 ? years : 0,
      skills,
      education: this.extractEducation(text),
    };
  }

  private mergeSkills(detected: string[], extracted: string[]): string[] {
    const result: string[] = [];
    const seen = new Set<string>();

    for (const raw of [...detected, ...extracted]) {
      const canonical = skillNormalizer.normalize(raw) ?? raw.trim();
      const key = normalizeForSearch(canonical);
      if (!key || seen.has(key)) continue;
      seen.add(key);
      result.push(canonical);
      if (result.length >= MAX_EXTRACTED_SKILLS) break;
    }

    return result;
  }

  private isStopSectionHeader(line: string): boolean {
    if (line.length > 70 || line.includes(',') || line.includes(';')) return false;
    if (/^[-•·▪▸*+]/.test(line)) return false;
    return STOP_SECTION_KEYWORDS_RE.test(line);
  }

  private extractSectionSkills(
    text: string,
    pii: { fullName: string; email: string | null; phone: string | null },
  ): string[] {
    if (!text.trim()) return [];
    const lines = text.split(/\r?\n/);
    const candidateLines: string[] = [];
    let inSkillSection = false;
    let capturedLines = 0;

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) {
        if (inSkillSection && capturedLines > 0 && candidateLines[candidateLines.length - 1] === '') {
          inSkillSection = false;
        } else if (inSkillSection) {
          candidateLines.push('');
        }
        continue;
      }

      if (this.isStopSectionHeader(line)) {
        inSkillSection = false;
        continue;
      }

      if (SKILL_SECTION_HEADER_RE.test(line)) {
        inSkillSection = true;
        capturedLines = 0;
        continue;
      }

      const inlineMatch = line.match(INLINE_SKILL_LINE_RE);
      if (inlineMatch?.[1]) {
        candidateLines.push(inlineMatch[1]);
        if (inSkillSection) capturedLines += 1;
        continue;
      }

      if (inSkillSection) {
        const lastIndex = candidateLines.length - 1;
        const prevLine = lastIndex >= 0 ? candidateLines[lastIndex] : '';
        if (
          prevLine
          && !/[,;|•·▪▸.:]$/.test(prevLine)
          && /^[\p{Ll})]/u.test(line)
        ) {
          // Rejoin PDF line-wrapped phrases (e.g. "Quản lý thời\ngian" or "(Cơ\nbản)")
          candidateLines[lastIndex] = `${prevLine} ${line}`;
        } else {
          candidateLines.push(line);
          capturedLines += 1;
          if (capturedLines >= 25) {
            inSkillSection = false;
          }
        }
      }
    }

    const normalizedFullName = normalizeForSearch(pii.fullName);
    const extracted: string[] = [];

    for (const rawLine of candidateLines) {
      if (!rawLine) continue;
      const cleanedLine = rawLine
        .replace(/^[\s\-–—*+•·▪▸]+/, '')
        .replace(/^\d+[.)]\s+/, '')
        .replace(CATEGORY_PREFIX_RE, '')
        .trim();

      if (!cleanedLine) continue;

      // Preserve simple parenthetical phrases without breaking on commas inside (...)
      const protectedParens = cleanedLine.replace(/\(([^()]{1,40})\)/g, (match) => match.replace(/,/g, ' / '));
      const tokens = protectedParens.split(/[,;|•·▪▸]+/);

      for (const rawToken of tokens) {
        const cleaned = this.cleanSkillToken(rawToken, pii, normalizedFullName);
        if (cleaned) {
          extracted.push(cleaned);
        }
      }
    }

    return extracted;
  }

  private cleanSkillToken(
    rawToken: string,
    pii: { fullName: string; email: string | null; phone: string | null },
    normalizedFullName: string,
  ): string | null {
    let token = rawToken
      .replace(/^[\s\-–—*+•·▪▸.:]+/, '')
      .replace(/[\s.:;]+$/, '')
      .replace(CATEGORY_PREFIX_RE, '')
      .replace(PROFICIENCY_SUFFIX_RE, '')
      .replace(/\s+/g, ' ')
      .trim();

    if (!token) return null;

    // Strip wrapping unmatched parentheses left over from partial splits
    token = token.replace(/^[()]+|[()]+$/g, '').trim();
    if (!token) return null;

    // Reject PII, URLs, pure numbers/years/date ranges, education/objective phrases
    if (
      token.includes('@')
      || /(?:https?:\/\/|www\.)/i.test(token)
      || /(?:\+84|0084|0)(?:[ .()-]*\d){8,11}/.test(token)
      || /^[\d\s.%+/:\-–—]+$/.test(token)
      || EDUCATION_OR_GOAL_TOKEN_RE.test(token)
    ) {
      return null;
    }

    // If token is formatted as "<Canonical Skill>: <detail>" (e.g. "Tiếng Anh: IELTS 7.5"), collapse to canonical key
    const colonIndex = token.indexOf(':');
    if (colonIndex > 0) {
      const beforeColon = token.slice(0, colonIndex).trim();
      const canonicalPrefix = skillNormalizer.normalize(beforeColon);
      if (canonicalPrefix) {
        return canonicalPrefix;
      }
    }

    const strippedPrefix = token.replace(PROFICIENCY_PREFIX_RE, '').trim();
    if (strippedPrefix.length >= 2) {
      token = strippedPrefix.replace(PROFICIENCY_SUFFIX_RE, '').trim() || strippedPrefix;
    }

    const canonical = skillNormalizer.normalize(token);
    if (canonical) {
      return canonical;
    }

    if (token.length < 2 || token.length > 45) return null;
    const words = token.split(/\s+/).filter(Boolean);
    if (words.length > 6) return null;

    const searchKey = normalizeForSearch(token);
    if (!searchKey || STOP_SKILLS.has(searchKey)) return null;

    if (pii.email && token.toLowerCase().includes(pii.email)) return null;
    if (pii.phone && token.replace(/\D/g, '').includes(pii.phone)) return null;
    if (normalizedFullName && (searchKey === normalizedFullName || (words.length >= 2 && normalizedFullName.includes(searchKey)))) {
      return null;
    }

    // Capitalize first letter if lowercase, preserving acronyms like KPI/CRM/B2B
    if (/^[a-zàáạảãâầấậẩẫăằắặẳẵèéẹẻẽêềếệểễìíịỉĩòóọỏõôồốộổỗơờớợởỡùúụủũưừứựửữỳýỵỷỹđ]/.test(token)) {
      return token.charAt(0).toUpperCase() + token.slice(1);
    }

    return token;
  }

  private extractEducation(text: string): string | null {
    const line = text
      .split(/\r?\n/)
      .map((entry) => entry.trim())
      .find((entry) =>
        entry.length >= 6
        && entry.length <= 120
        && !entry.includes('@')
        && !/(?:\+84|0)\d{8,10}/.test(entry)
        && /(?:^|[^\p{L}\p{N}])(đại\s+học|cao\s+đẳng|học\s+viện|thạc\s+sĩ|cử\s+nhân|kỹ\s+sư|university|college|bachelor|master)(?:$|[^\p{L}\p{N}])/iu.test(entry),
      );
    return line ?? null;
  }

  private extractPhone(text: string): string | null {
    const match = text.match(/(?:\+84|0084|0)(?:[ .()-]*)(?:3|5|7|8|9|12|16|18|19)(?:[ .()-]*\d){8}/);
    if (!match) return null;
    const compact = match[0].replace(/[ .()-]/g, '');
    return compact.startsWith('+84') ? `0${compact.slice(3)}` : compact.startsWith('0084') ? `0${compact.slice(4)}` : compact;
  }

  private firstMeaningfulLine(text: string): string | null {
    return text.split(/\r?\n/).map((line) => line.trim()).find((line) => line.length >= 3 && line.length <= 80 && !line.includes('@') && !/^(curriculum vitae|resume|cv)$/i.test(line)) ?? null;
  }
}
