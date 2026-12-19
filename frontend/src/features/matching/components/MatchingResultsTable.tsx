import React, { useState } from 'react';
import {
  CheckCircle2,
  ChevronRight,
  ExternalLink,
  LoaderCircle,
  Trophy,
  XCircle,
} from 'lucide-react';
import { MatchResult } from '../../../types';
import { openCandidateCvFile } from '../../../shared/platform/fileViewer';
import { useSafeAuth } from '../../auth/useSafeAuth';
import { useIsMobileViewport } from '../../../shared/hooks/useIsMobileViewport';

interface MatchingResultsTableProps {
  selectedJobId: string;
  jobTitle?: string;
  results: MatchResult[];
  isLoading: boolean;
  onOpenInsight: (result: MatchResult, section?: 'overview' | 'score' | 'skills') => void;
}

export const MatchingResultsTable: React.FC<MatchingResultsTableProps> = ({
  selectedJobId,
  jobTitle,
  results,
  isLoading,
  onOpenInsight,
}) => {
  const { user } = useSafeAuth();
  const isMobile = useIsMobileViewport();
  const [expandedSkillIds, setExpandedSkillIds] = useState<Set<string>>(new Set());
  const toggleExpandSkills = (id: string) => {
    setExpandedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const renderScoreBadge = (score: number) => {
    if (score >= 80) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          <span>{score}/100 • Rất phù hợp</span>
        </span>
      );
    }
    if (score >= 50) {
      return (
        <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-bold text-amber-700">
          <span className="h-2 w-2 rounded-full bg-amber-500" />
          <span>{score}/100 • Khá phù hợp</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full border border-rose-200 bg-rose-50 px-2.5 py-1 text-xs font-bold text-rose-700">
        <span className="h-2 w-2 rounded-full bg-rose-500" />
        <span>{score}/100 • Cần cân nhắc</span>
      </span>
    );
  };

  return (
    <section className="glass-panel overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-sm">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/50 px-6 py-4">
        <div className="flex items-center gap-2.5">
          <Trophy className="h-5 w-5 text-amber-500" />
          <div>
            <h2 className="text-base font-bold text-slate-800">
              Bảng xếp hạng ứng viên {jobTitle ? `— ${jobTitle}` : ''}
            </h2>
            <p className="text-xs text-slate-500">
              Sắp xếp giảm dần theo điểm đánh giá độ phù hợp của Google Gemini AI
            </p>
          </div>
        </div>

        {results.length > 0 && (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            Tổng cộng {results.length} kết quả
          </span>
        )}
      </div>

      {/* Body */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <LoaderCircle className="h-5 w-5 animate-spin text-blue-600" />
          <span>Đang tải bảng xếp hạng...</span>
        </div>
      ) : results.length === 0 ? (
        <div className="py-16 text-center text-sm text-slate-400">
          {selectedJobId
            ? 'Chưa có kết quả đánh giá nào cho vị trí này. Hãy chọn ứng viên ở trên và bấm Chạy AI Matching.'
            : 'Hãy chọn một Job Description ở Bước 1 để xem bảng xếp hạng ứng viên.'}
        </div>
      ) : isMobile ? (
        <div className="divide-y divide-slate-100">
          {results.map((result, idx) => (
            <div
              key={result.id}
              onClick={() => onOpenInsight(result)}
              className="space-y-3 p-4 transition active:bg-blue-50/40"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="shrink-0 whitespace-nowrap text-xs font-bold text-slate-600">
                      {idx === 0 ? '🥇 #1' : idx === 1 ? '🥈 #2' : idx === 2 ? '🥉 #3' : `#${idx + 1}`}
                    </span>
                    <h3 className="truncate text-sm font-bold text-slate-900">
                      {result.candidate?.fullName || 'Ứng viên'}
                    </h3>
                  </div>
                  {result.candidate?.email && (
                    <p className="mt-0.5 truncate text-xs text-slate-500">{result.candidate.email}</p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onOpenInsight(result, 'score');
                  }}
                  className="shrink-0 rounded-full transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-blue-400"
                  title="Xem chi tiết điểm số & 6 nhóm tiêu chí"
                >
                  {renderScoreBadge(result.score)}
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                {(expandedSkillIds.has(result.id) ? result.matchedSkills : result.matchedSkills.slice(0, 3)).map((skill) => (
                  <button
                    key={`m-${skill}`}
                    type="button"
                    onClick={() => onOpenInsight(result, 'skills')}
                    className="inline-flex items-center gap-0.5 rounded border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 hover:bg-emerald-100"
                    title="Mở phần Đối chiếu Năng lực"
                  >
                    <CheckCircle2 className="h-2.5 w-2.5" />
                    {skill}
                  </button>
                ))}
                {(expandedSkillIds.has(result.id) ? result.missingSkills : result.missingSkills.slice(0, 2)).map((skill) => (
                  <button
                    key={`x-${skill}`}
                    type="button"
                    onClick={() => onOpenInsight(result, 'skills')}
                    className="inline-flex items-center gap-0.5 rounded border border-rose-200 bg-rose-50 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 hover:bg-rose-100"
                    title="Mở phần Đối chiếu Năng lực"
                  >
                    <XCircle className="h-2.5 w-2.5" />
                    {skill}
                  </button>
                ))}
                {(result.matchedSkills.length > 3 || result.missingSkills.length > 2) && (
                  <button
                    type="button"
                    onClick={() => toggleExpandSkills(result.id)}
                    className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 hover:bg-slate-300"
                  >
                    {expandedSkillIds.has(result.id)
                      ? 'Thu gọn'
                      : `+${Math.max(0, result.matchedSkills.length - 3) + Math.max(0, result.missingSkills.length - 2)}`}
                  </button>
                )}
              </div>

              <p className="line-clamp-2 text-xs leading-relaxed text-slate-600">{result.summary}</p>

              <div className="flex items-center justify-end gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                <button
                  type="button"
                  onClick={() =>
                    void openCandidateCvFile({
                      candidateId: result.candidateId,
                      fileName: result.candidate?.fileName,
                      userId: user?.id,
                    })
                  }
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                >
                  <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                  <span>CV gốc</span>
                </button>
                <button
                  type="button"
                  onClick={() => onOpenInsight(result)}
                  className="inline-flex min-h-[38px] items-center gap-1 rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-700"
                >
                  <span>AI Insight</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[960px] text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <tr>
                <th className="w-16 px-4 py-3 text-center">Hạng</th>
                <th className="px-4 py-3">Ứng viên</th>
                <th className="px-4 py-3">Điểm số AI</th>
                <th className="px-4 py-3">Kỹ năng khớp / thiếu</th>
                <th className="px-4 py-3">Nhận xét tóm tắt</th>
                <th className="px-4 py-3 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {results.map((result, idx) => (
                <tr
                  key={result.id}
                  onClick={() => onOpenInsight(result)}
                  className="cursor-pointer transition hover:bg-blue-50/40"
                >
                  <td className="px-4 py-3.5 text-center font-bold text-slate-600">
                    {idx === 0
                      ? '🥇 1'
                      : idx === 1
                        ? '🥈 2'
                        : idx === 2
                          ? '🥉 3'
                          : `#${idx + 1}`}
                  </td>

                  <td className="px-4 py-3.5">
                    <div className="text-sm font-bold text-slate-900">
                      {result.candidate?.fullName || 'Ứng viên'}
                    </div>
                    {result.candidate?.email && (
                      <div className="mt-0.5 text-[11px] text-slate-500">
                        {result.candidate.email}
                      </div>
                    )}
                  </td>

                  <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => onOpenInsight(result, 'score')}
                      className="rounded-full transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                      title="Xem chi tiết điểm số & 6 nhóm tiêu chí"
                    >
                      {renderScoreBadge(result.score)}
                    </button>
                  </td>

                  <td className="px-4 py-3.5" onClick={(e) => e.stopPropagation()}>
                    <div className="flex max-w-[260px] flex-wrap items-center gap-1">
                      {(expandedSkillIds.has(result.id) ? result.matchedSkills : result.matchedSkills.slice(0, 3)).map((skill) => (
                        <button
                          key={`m-${skill}`}
                          type="button"
                          onClick={() => onOpenInsight(result, 'skills')}
                          className="inline-flex items-center gap-0.5 rounded bg-emerald-50 hover:bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200 transition cursor-pointer"
                          title="Mở phần Đối chiếu Năng lực"
                        >
                          <CheckCircle2 className="h-2.5 w-2.5" />
                          {skill}
                        </button>
                      ))}
                      {(expandedSkillIds.has(result.id) ? result.missingSkills : result.missingSkills.slice(0, 2)).map((skill) => (
                        <button
                          key={`x-${skill}`}
                          type="button"
                          onClick={() => onOpenInsight(result, 'skills')}
                          className="inline-flex items-center gap-0.5 rounded bg-rose-50 hover:bg-rose-100 px-1.5 py-0.5 text-[10px] font-semibold text-rose-700 border border-rose-200 transition cursor-pointer"
                          title="Mở phần Đối chiếu Năng lực"
                        >
                          <XCircle className="h-2.5 w-2.5" />
                          {skill}
                        </button>
                      ))}
                      {(result.matchedSkills.length > 3 || result.missingSkills.length > 2) && (
                        <button
                          type="button"
                          onClick={() => toggleExpandSkills(result.id)}
                          className="rounded bg-slate-200/80 hover:bg-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 transition cursor-pointer"
                        >
                          {expandedSkillIds.has(result.id)
                            ? 'Thu gọn'
                            : `+${Math.max(0, result.matchedSkills.length - 3) + Math.max(0, result.missingSkills.length - 2)}`}
                        </button>
                      )}
                    </div>
                  </td>

                  <td className="max-w-md px-4 py-3.5 text-slate-600">
                    <p className="line-clamp-2 leading-relaxed">{result.summary}</p>
                  </td>

                  <td
                    className="px-4 py-3.5 text-right"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          void openCandidateCvFile({
                            candidateId: result.candidateId,
                            fileName: result.candidate?.fileName,
                            userId: user?.id,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50"
                        title="Xem CV gốc"
                      >
                        <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                        <span>CV gốc</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onOpenInsight(result)}
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-700 hover:bg-blue-100"
                      >
                        <span>AI Insight</span>
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
};
