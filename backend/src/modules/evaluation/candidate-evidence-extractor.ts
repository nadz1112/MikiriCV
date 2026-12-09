import { redactPiiText } from '../candidates/ai-matching-payload.js';
import { skillNormalizer } from '../skills/skill-dictionary.js';
import { normalizeForSearch } from '../../common/utils/normalize-for-search.js';

export interface CandidateEvidenceProfile {
  skills: string[];
  yearsOfExperience: number;
  experienceEvidence: string[];
  projectEvidence: string[];
  softSkillEvidence: string[];
  educationEvidence: string[];
  cvQuality: {
    hasSections: boolean;
    hasDates: boolean;
    hasConsistentStructure: boolean;
  };
  limitations: string[];
}

function sanitizeCandidateText(
  text: string,
  pii: { fullName?: string | null; email?: string | null; phone?: string | null; fileName?: string | null },
): string {
  let safe = redactPiiText(text);
  for (const value of [pii.fullName, pii.email, pii.phone, pii.fileName]) {
    if (value?.trim()) {
      const escaped = value.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      safe = safe.replace(new RegExp(escaped, 'gi'), '[đã ẩn]');
    }
  }
  return safe
    .replace(/\b(?:quận|phường|địa chỉ)[^\n]{0,100}/gi, '[địa chỉ đã ẩn]')
    .replace(/\b(?:nam|nữ)\b/gi, '[giới tính đã ẩn]')
    .replace(/\b(?:tuổi|age)\b\s*\d{1,3}/gi, '[tuổi đã ẩn]');
}

export function sanitizeCandidateSkills(
  skills: string[],
  pii: { fullName?: string | null; email?: string | null; phone?: string | null; fileName?: string | null } = {},
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const normalizedFullName = pii.fullName?.trim() ? normalizeForSearch(pii.fullName) : '';
  const normalizedFileBase = pii.fileName?.trim()
    ? normalizeForSearch(pii.fileName.replace(/\.[^.]+$/, ''))
    : '';
  const cleanPhone = pii.phone ? pii.phone.replace(/\D/g, '') : '';

  for (const rawSkill of skills) {
    if (!rawSkill || typeof rawSkill !== 'string') continue;
    const canonical = skillNormalizer.normalize(rawSkill);
    if (canonical) {
      const key = normalizeForSearch(canonical);
      if (key && !seen.has(key)) {
        seen.add(key);
        result.push(canonical);
      }
      continue;
    }

    const cleaned = rawSkill.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 2 || cleaned.length > 50) continue;
    if (cleaned.includes('@') || /(?:https?:\/\/|www\.)/i.test(cleaned)) continue;
    if (pii.email && cleaned.toLowerCase().includes(pii.email.trim().toLowerCase())) continue;
    if (cleanPhone && cleaned.replace(/\D/g, '').includes(cleanPhone)) continue;

    const redacted = sanitizeCandidateText(cleaned, pii);
    if (
      redacted.includes('[đã ẩn]')
      || redacted.includes('[email đã ẩn]')
      || redacted.includes('[số điện thoại đã ẩn]')
      || redacted.includes('[địa chỉ đã ẩn]')
      || redacted.includes('[giới tính đã ẩn]')
      || redacted.includes('[tuổi đã ẩn]')
    ) {
      continue;
    }

    const key = normalizeForSearch(cleaned);
    if (!key) continue;
    const words = cleaned.split(/\s+/).filter(Boolean);
    if (normalizedFullName && (key === normalizedFullName || (words.length >= 2 && normalizedFullName.includes(key)))) {
      continue;
    }
    if (normalizedFileBase && (key === normalizedFileBase || (words.length >= 2 && normalizedFileBase.includes(key)))) {
      continue;
    }

    if (!seen.has(key)) {
      seen.add(key);
      result.push(cleaned);
    }
  }

  return result.slice(0, 25);
}

export function extractCandidateEvidence(
  candidate: {
    fullName?: string | null;
    email?: string | null;
    phone?: string | null;
    fileName?: string | null;
    rawText?: string | null;
    skills: string[];
    yearsOfExperience: number;
  },
): CandidateEvidenceProfile {
  const pii = {
    fullName: candidate.fullName,
    email: candidate.email,
    phone: candidate.phone,
    fileName: candidate.fileName,
  };
  const safeText = sanitizeCandidateText(candidate.rawText ?? '', pii);
  const lines = safeText.split(/\r?\n/).map((line) => line.trim()).filter((line) => line.length >= 15);
  const projectEvidence = lines
    .filter((line) => /(project|dự án|ứng dụng|hệ thống|api|rest|database|cơ sở dữ liệu|chiến dịch|campaign|doanh số|doanh thu|kpi|báo cáo|quy trình|sự kiện|event|khách hàng|hợp đồng|kế hoạch|tuyển dụng|đào tạo|kiểm toán|ngân sách|xuất nhập khẩu)/i.test(line))
    .slice(0, 20);
  const experienceEvidence = lines
    .filter((line) => /(experience|kinh nghiệm|làm việc|phụ trách|phát triển|triển khai|vận hành|quản lý|tư vấn|thực hiện|lập|kiểm soát|hỗ trợ)/i.test(line))
    .slice(0, 20);
  const softSkillEvidence = lines
    .filter((line) => /(giao tiếp|communication|teamwork|làm việc nhóm|problem solving|giải quyết vấn đề|leadership|lãnh đạo|tự học|adaptability|đàm phán|thuyết trình)/i.test(line))
    .slice(0, 12);
  const educationEvidence = lines
    .filter((line) => /(học|trường|đại học|cao đẳng|chứng chỉ|ielts|toeic|bằng|cử nhân|thạc sĩ)/i.test(line))
    .slice(0, 12);
  const lower = safeText.toLowerCase();

  return {
    skills: sanitizeCandidateSkills(candidate.skills, pii),
    yearsOfExperience: Math.max(0, Math.min(30, Math.floor(candidate.yearsOfExperience || 0))),
    experienceEvidence,
    projectEvidence,
    softSkillEvidence,
    educationEvidence,
    cvQuality: {
      hasSections: /(kinh nghiệm|dự án|học vấn|kỹ năng|experience|projects|education|skills)/i.test(safeText),
      hasDates: /\b(?:20\d{2}|19\d{2})\b/.test(safeText),
      hasConsistentStructure: lines.length >= 8,
    },
    limitations: lower.includes('[địa chỉ đã ẩn]') || lower.includes('[tuổi đã ẩn]') || lower.includes('[giới tính đã ẩn]')
      ? ['Thông tin nhạy cảm đã được loại khỏi dữ liệu đánh giá.']
      : [],
  };
}
