import { sanitizeCandidateSkills } from '../evaluation/candidate-evidence-extractor.js';

/** An allowlist: never send CV text, identity, contact details, education or filenames. */
export function toMatchingProfile(candidate: { skills: string[]; yearsOfExperience: number }) {
  return {
    skills: sanitizeCandidateSkills(candidate.skills),
    yearsOfExperience: Math.max(0, Math.min(30, Math.floor(candidate.yearsOfExperience || 0))),
  };
}
