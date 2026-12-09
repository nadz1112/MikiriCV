import 'dotenv/config';
import { prisma } from '../config/database.js';
import { FieldParser } from '../modules/candidates/field-parser.js';
import { normalizeForSearch } from '../common/utils/normalize-for-search.js';
import { skillNormalizer } from '../modules/skills/skill-dictionary.js';

async function main() {
  const parser = new FieldParser();
  const candidates = await prisma.candidate.findMany({
    where: {
      rawText: { not: '' },
    },
    select: {
      id: true,
      fullName: true,
      fileName: true,
      email: true,
      phone: true,
      rawText: true,
      skills: true,
      extractionStatus: true,
      extractionMessage: true,
    },
  });

  let updatedCount = 0;
  let beforeWithSkills = 0;
  let afterWithSkills = 0;
  const skillFrequency = new Map<string, number>();

  for (const candidate of candidates) {
    if ((candidate.skills?.length ?? 0) > 0) {
      beforeWithSkills += 1;
    }

    const rawText = candidate.rawText ?? '';
    const parsed = parser.parse(rawText, candidate.fileName);
    const nextSkills = parsed.skills;

    if (nextSkills.length > 0) {
      afterWithSkills += 1;
    }

    for (const skill of nextSkills) {
      skillFrequency.set(skill, (skillFrequency.get(skill) ?? 0) + 1);
    }

    let nextStatus = candidate.extractionStatus;
    let nextMessage = candidate.extractionMessage;

    if (candidate.extractionStatus !== 'FAILED') {
      const missing: string[] = [];
      if (!candidate.email && !parsed.email) missing.push('email');
      if (!candidate.phone && !parsed.phone) missing.push('số điện thoại');
      if (nextSkills.length === 0) missing.push('kỹ năng');

      if (missing.length === 0) {
        nextStatus = 'SUCCESS';
        nextMessage = null;
      } else {
        nextStatus = 'WARNING';
        nextMessage = `Đã đọc nội dung nhưng chưa tìm thấy ${missing.join(', ')}.`;
      }
    }

    const nextSearchText = normalizeForSearch(`${candidate.fullName} ${nextSkills.join(' ')} ${rawText}`);
    const skillsChanged = JSON.stringify(candidate.skills ?? []) !== JSON.stringify(nextSkills);
    const statusChanged =
      candidate.extractionStatus !== nextStatus || candidate.extractionMessage !== nextMessage;

    if (skillsChanged || statusChanged) {
      await prisma.candidate.update({
        where: { id: candidate.id },
        data: {
          skills: nextSkills,
          searchText: nextSearchText,
          extractionStatus: nextStatus,
          extractionMessage: nextMessage,
        },
      });
      updatedCount += 1;
    }
  }

  const nonCanonicalFrequency = new Map<string, number>();
  for (const [skill, count] of skillFrequency.entries()) {
    if (!skillNormalizer.normalize(skill)) {
      nonCanonicalFrequency.set(skill, count);
    }
  }

  const topSkills = [...skillFrequency.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
    .slice(0, 20)
    .map(([skill, count]) => ({ skill, count }));

  const topNonCanonicalSkills = [...nonCanonicalFrequency.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'vi'))
    .map(([skill, count]) => ({ skill, count }));

  console.log(
    JSON.stringify(
      {
        scanned: candidates.length,
        updated: updatedCount,
        withSkillsBefore: beforeWithSkills,
        withSkillsAfter: afterWithSkills,
        topSkills,
        topNonCanonicalSkills,
      },
      null,
      2,
    ),
  );
}

main()
  .catch((error) => {
    console.error('Backfill candidate skills failed:', error instanceof Error ? error.message : String(error));
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
