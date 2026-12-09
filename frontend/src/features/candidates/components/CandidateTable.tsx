import React, { useRef, useEffect, useState } from 'react';
import { AlertTriangle, AlertCircle, FileText, ExternalLink, ChevronLeft, ChevronRight, ArrowUpDown, RotateCcw, Trash2 } from 'lucide-react';
import { CandidateItem, candidateApi } from '../api/candidateApi';
import { useCandidateFeatureStore } from '../store/candidateStore';
import { DeleteConfirmModal } from '../../../components/dashboard/DeleteConfirmModal';
import toast from 'react-hot-toast';
import { useAuthStore } from '../../auth/authStore';
import { useSubscriptionStore } from '../../subscription/subscriptionStore';
import type { Candidate } from '../../../types';
import { CandidateInsightDrawer } from '../../../components/dashboard/CandidateInsightDrawer';
import { useAutoRefresh } from '../../../shared/hooks/useAutoRefresh';
import { useIsMobileViewport } from '../../../shared/hooks/useIsMobileViewport';
import { useNetworkStore } from '../../../shared/offline/networkStore';
import { offlineDb } from '../../../shared/offline/offlineDb';
import { openCandidateCvFile } from '../../../shared/platform/fileViewer';
import { useSafeAuth } from '../../auth/useSafeAuth';

interface CandidateTableProps {
  candidates: CandidateItem[];
  total: number;
  page: number;
  limit: number;
  isLoading: boolean;
  onPageChange: (newPage: number) => void;
  onCandidateDeleted?: () => void;
}

export const CandidateTable: React.FC<CandidateTableProps> = ({
  candidates,
  total,
  page,
  limit,
  isLoading,
  onPageChange,
  onCandidateDeleted,
}) => {
  const isAdmin = useAuthStore((state) => state.user?.role === 'ADMIN');
  const { user } = useSafeAuth();
  const isMobile = useIsMobileViewport();
  const isOnline = useNetworkStore((state) => state.isOnline);
  const subscription = useSubscriptionStore((state) => state.subscription);
  const {
    selectedCandidateIds,
    toggleSelect,
    toggleSelectAll,
    removeCandidateId,
    filter,
    setSort,
    setLimit,
    resetFilter,
  } = useCandidateFeatureStore();
  void subscription;
  const showMatchScore = !isAdmin && Boolean(filter.jobId);

  const [candidateToDelete, setCandidateToDelete] = useState<Candidate | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [reextractingId, setReextractingId] = useState<string | null>(null);
  const [expandedSkillIds, setExpandedSkillIds] = useState<Set<string>>(new Set());
  const toggleExpandSkills = (id: string) => {
    setExpandedSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const [detailCandidate, setDetailCandidate] = useState<Candidate | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const detailRequest = useRef(0);
  useEffect(() => () => { detailRequest.current++; }, []);
  const closeDetail = () => { detailRequest.current++; setDetailCandidate(null); };
  const openDetail = async (candidate: Candidate, background = false, signal?: AbortSignal) => {
    const request = ++detailRequest.current;
    if (!background) { setDetailCandidate(candidate); setDetailLoading(true); setDetailError(''); }
    try {
      const detail = signal ? await candidateApi.getById(candidate.id, signal) : await candidateApi.getById(candidate.id);
      if (!signal?.aborted && request === detailRequest.current) { setDetailCandidate(detail); setDetailError(''); }
    } catch {
      if (user?.id) {
        const pinned = await offlineDb.getPinnedCv(user.id, candidate.id);
        if (pinned && !signal?.aborted && request === detailRequest.current) {
          setDetailCandidate(pinned.candidate);
          setDetailError('');
          return;
        }
      }
      if (!signal?.aborted && request === detailRequest.current) setDetailError('Không thể tải chi tiết ứng viên. Vui lòng thử lại.');
    } finally {
      if (!signal?.aborted && request === detailRequest.current) setDetailLoading(false);
    }
  };
  useAutoRefresh((signal) => detailCandidate ? openDetail(detailCandidate, true, signal) : undefined, isAdmin && Boolean(detailCandidate) && !detailLoading);

  const handleReextract = async (candidateId: string) => {
    if (reextractingId) return;
    setReextractingId(candidateId);
    try {
      const res = await candidateApi.reextract(candidateId);
      if (res.data?.extractionStatus === 'FAILED') {
        toast.error(res.data.extractionMessage || 'Vẫn chưa thể đọc nội dung văn bản từ tệp CV');
      } else {
        toast.success(res.message || 'Đã trích xuất lại thông tin hồ sơ');
      }
      onCandidateDeleted?.();
    } catch {
      // Lỗi hiển thị qua httpClient interceptor
    } finally {
      setReextractingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!candidateToDelete) return;
    setIsDeleting(true);
    try {
      await candidateApi.delete(candidateToDelete.id);
      removeCandidateId(candidateToDelete.id);
      if (detailCandidate?.id === candidateToDelete.id) closeDetail();
      toast.success(`Đã xóa hồ sơ ứng viên ${candidateToDelete.fullName}`);
      setCandidateToDelete(null);
      if (onCandidateDeleted) {
        onCandidateDeleted();
      }
    } catch {
      toast.error('Xóa ứng viên thất bại');
    } finally {
      setIsDeleting(false);
    }
  };

  const headerCheckboxRef = useRef<HTMLInputElement>(null);

  const selectableVisibleIds = candidates.map((c) => c.id);
  const selectedVisibleCount = selectableVisibleIds.filter((id) =>
    selectedCandidateIds.includes(id),
  ).length;
  const isAllVisibleSelected =
    selectableVisibleIds.length > 0 && selectedVisibleCount === selectableVisibleIds.length;
  const isIndeterminate = selectedVisibleCount > 0 && !isAllVisibleSelected;

  useEffect(() => {
    if (headerCheckboxRef.current) {
      headerCheckboxRef.current.indeterminate = isIndeterminate;
    }
  }, [isIndeterminate]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const renderScoreBadge = (score: number | null) => {
    if (score === null || score === undefined) {
      return <span className="text-slate-400 font-mono">—</span>;
    }
    if (score >= 80) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700 border border-emerald-200">
          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
          {score}
        </span>
      );
    }
    if (score >= 50) {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-xs font-semibold text-amber-700 border border-amber-200">
          <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
          {score}
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2.5 py-0.5 text-xs font-semibold text-red-700 border border-red-200">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        {score}
      </span>
    );
  };

  const renderStatusBadge = (status: 'SUCCESS' | 'WARNING' | 'FAILED', message: string | null) => {
    if (status === 'SUCCESS') {
      return (
        <span className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full border border-emerald-100">
          Thành công
        </span>
      );
    }
    if (status === 'WARNING') {
      return (
        <span
          className="group relative inline-flex cursor-help items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-700 border border-amber-200"
          title={message || 'Cần xem lại thông tin trích xuất'}
        >
          <AlertTriangle className="h-3 w-3 text-amber-600" />
          <span>Cần xem lại</span>
        </span>
      );
    }
    return (
      <span
        className="group relative inline-flex cursor-help items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-medium text-red-700 border border-red-200"
        title={message || 'Không thể đọc nội dung văn bản'}
      >
        <AlertCircle className="h-3 w-3 text-red-600" />
        <span>Thất bại</span>
      </span>
    );
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm transition">
      {/* Header thông tin & sắp xếp */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-5 py-4 bg-slate-50/50">
        <div className="flex items-center gap-3">
          <span className="text-sm font-semibold text-slate-800">
            Tìm thấy <span className="font-bold text-blue-600">{total}</span> ứng viên phù hợp
          </span>
          {!isAdmin && selectedCandidateIds.length > 0 && (
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-xs font-medium text-blue-800">
              Đã chọn {selectedCandidateIds.length}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <ArrowUpDown className="h-3.5 w-3.5 text-slate-400" />
          <span className="text-xs text-slate-500">Sắp xếp:</span>
          <select
            value={filter.sort}
            onChange={(e) => { const value = e.target.value; if (value === 'createdAt' || value === 'yearsOfExperience' || value === 'fullName') setSort(value); }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500"
          >
            <option value="createdAt">Mới nhất</option>
            <option value="yearsOfExperience">Kinh nghiệm nhiều nhất</option>
            <option value="fullName">Họ tên (A-Z)</option>
          </select>
        </div>
      </div>

      {/* Loading progress line */}
      <div className="relative h-0.5 w-full bg-transparent overflow-hidden">
        {isLoading && (
          <div className="absolute inset-0 bg-blue-600 animate-[pulse_1s_ease-in-out_infinite]" />
        )}
      </div>

      {/* Table Content */}
      {candidates.length === 0 && !isLoading ? (
        <div className="py-16 text-center">
          <FileText className="mx-auto h-12 w-12 text-slate-300" />
          <h3 className="mt-4 text-base font-semibold text-slate-800">Không tìm thấy ứng viên phù hợp</h3>
          <p className="mt-1 text-sm text-slate-500 max-w-sm mx-auto">
            Thử điều chỉnh từ khóa tìm kiếm, giảm số năm kinh nghiệm hoặc bỏ bớt các kỹ năng đã chọn.
          </p>
          <button
            type="button"
            onClick={resetFilter}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-50 px-4 py-2 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition"
          >
            Đặt lại bộ lọc
          </button>
        </div>
      ) : isMobile ? (
        <div className={`divide-y divide-slate-100 ${isLoading ? 'opacity-60 pointer-events-none' : ''}`}>
          {!isAdmin && selectableVisibleIds.length > 0 && (
            <div className="flex items-center justify-between bg-slate-50/70 px-4 py-2.5 text-xs">
              <label className="inline-flex items-center gap-2 font-medium text-slate-700">
                <input
                  type="checkbox"
                  ref={headerCheckboxRef}
                  checked={isAllVisibleSelected}
                  disabled={selectableVisibleIds.length === 0}
                  onChange={() => toggleSelectAll(selectableVisibleIds)}
                  className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                />
                <span>Chọn tất cả ({selectableVisibleIds.length})</span>
              </label>
            </div>
          )}
          {candidates.map((candidate) => {
            const isSelected = !isAdmin && selectedCandidateIds.includes(candidate.id);
            return (
              <div
                key={candidate.id}
                className={`space-y-2.5 p-4 transition ${isSelected ? 'bg-blue-50/50' : 'bg-white'}`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    {!isAdmin && (
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(candidate.id)}
                        title={
                          candidate.extractionStatus === 'FAILED'
                            ? 'Hồ sơ lỗi trích xuất (có thể chọn để xóa hàng loạt)'
                            : 'Chọn ứng viên để chạy AI Matching hoặc xóa hàng loạt'
                        }
                        className="mt-1 h-5 w-5 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                      />
                    )}
                    <div className="min-w-0">
                      {isAdmin ? (
                        <button
                          type="button"
                          onClick={() => void openDetail(candidate)}
                          className="text-left text-sm font-bold text-blue-700 hover:underline"
                        >
                          {candidate.fullName}
                        </button>
                      ) : (
                        <div className="truncate text-sm font-bold text-slate-900">{candidate.fullName}</div>
                      )}
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-slate-500">
                        <span className="font-semibold text-slate-700">{candidate.yearsOfExperience} năm KN</span>
                        {candidate.email && <span>• {candidate.email}</span>}
                      </div>
                      {isAdmin && (
                        <div className="mt-1 text-xs text-slate-500">
                          {candidate.uploadedBy?.fullName || 'Không xác định'}
                          {candidate.uploadedBy?.companyName ? ` · ${candidate.uploadedBy.companyName}` : ''}
                        </div>
                      )}
                    </div>
                  </div>
                  <div className="flex shrink-0 flex-col items-end gap-1">
                    {showMatchScore && renderScoreBadge(candidate.matchScore)}
                    {renderStatusBadge(candidate.extractionStatus, candidate.extractionMessage)}
                  </div>
                </div>

                {candidate.skills.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1">
                    {(expandedSkillIds.has(candidate.id) ? candidate.skills : candidate.skills.slice(0, 3)).map((skill) => (
                      <span
                        key={skill}
                        className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {skill}
                      </span>
                    ))}
                    {candidate.skills.length > 3 && (
                      <button
                        type="button"
                        onClick={() => toggleExpandSkills(candidate.id)}
                        className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 hover:bg-slate-300"
                      >
                        {expandedSkillIds.has(candidate.id)
                          ? 'Thu gọn'
                          : `+${candidate.skills.length - 3}`}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                  {!isAdmin && (candidate.extractionStatus === 'FAILED' || candidate.extractionStatus === 'WARNING') && (
                    <button
                      type="button"
                      disabled={reextractingId === candidate.id || !isOnline}
                      onClick={() => void handleReextract(candidate.id)}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2.5 py-1 text-xs font-semibold text-amber-800 disabled:opacity-50"
                    >
                      <RotateCcw className={`h-3 w-3 ${reextractingId === candidate.id ? 'animate-spin' : ''}`} />
                      <span>{reextractingId === candidate.id ? 'Đang đọc...' : 'Thử lại trích xuất'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      void openCandidateCvFile({
                        candidateId: candidate.id,
                        fileName: candidate.fileName,
                        userId: user?.id,
                      })
                    }
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-blue-600"
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Xem CV</span>
                  </button>
                  <button
                    type="button"
                    disabled={!isOnline}
                    onClick={() => setCandidateToDelete(candidate)}
                    className="inline-flex min-h-[36px] items-center justify-center rounded-lg px-2.5 py-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600 disabled:opacity-40"
                    title="Xóa ứng viên"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table
            className={`w-full min-w-[960px] text-left text-sm transition-opacity duration-200 ${
              isLoading ? 'opacity-60 pointer-events-none' : 'opacity-100'
            }`}
          >
            <thead className="bg-slate-50 text-[11px] uppercase font-semibold text-slate-500 tracking-wider border-b border-slate-200">
              <tr>
                {!isAdmin && <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    ref={headerCheckboxRef}
                    checked={isAllVisibleSelected}
                    disabled={selectableVisibleIds.length === 0}
                    onChange={() => toggleSelectAll(selectableVisibleIds)}
                    className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer disabled:cursor-not-allowed disabled:opacity-40"
                    title="Chọn tất cả hồ sơ đang hiển thị"
                  />
                </th>}
                <th className="px-4 py-3">Họ tên</th>
                {isAdmin && <th className="px-4 py-3">Người tải lên</th>}
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">SĐT</th>
                <th className="px-4 py-3 text-center">Kinh nghiệm</th>
                <th className="px-4 py-3">Kỹ năng</th>
                {showMatchScore && <th className="px-4 py-3 text-center">Điểm AI</th>}
                <th className="px-4 py-3 text-center">Trích xuất</th>
                <th className="px-4 py-3 text-right">CV gốc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {candidates.map((candidate) => {
                const isSelected = !isAdmin && selectedCandidateIds.includes(candidate.id);
                return (
                  <tr
                    key={candidate.id}
                    className={`transition-colors ${
                      isSelected ? 'bg-blue-50/50 hover:bg-blue-50' : 'hover:bg-slate-50/80'
                    }`}
                  >
                    {!isAdmin && <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(candidate.id)}
                        title={
                          candidate.extractionStatus === 'FAILED'
                            ? 'Chọn hồ sơ lỗi để xóa hàng loạt'
                            : 'Chọn ứng viên để chạy AI Matching'
                        }
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer"
                      />
                    </td>}
                    <td className="px-4 py-3">
                      {isAdmin ? <button type="button" onClick={() => void openDetail(candidate)} className="font-semibold text-blue-700 hover:underline" title="Xem chi tiết ứng viên">{candidate.fullName}</button> : <div className="font-semibold text-slate-900">{candidate.fullName}</div>}
                      {candidate.education && (
                        <div className="text-xs text-slate-400 truncate max-w-[200px]" title={candidate.education}>
                          {candidate.education}
                        </div>
                      )}
                    </td>
                    {isAdmin && <td className="px-4 py-3"><div className="font-medium text-slate-800">{candidate.uploadedBy?.fullName || 'Không xác định'}</div><div className="text-xs text-slate-500">{candidate.uploadedBy?.companyName || '—'}</div></td>}
                    <td className="px-4 py-3 text-slate-600 text-xs">{candidate.email || '—'}</td>
                    <td className="px-4 py-3 text-slate-600 text-xs font-mono">{candidate.phone || '—'}</td>
                    <td className="px-4 py-3 text-center text-xs font-medium text-slate-800">
                      {candidate.yearsOfExperience} năm
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex max-w-[280px] flex-wrap items-center gap-1">
                        {(expandedSkillIds.has(candidate.id) ? candidate.skills : candidate.skills.slice(0, 4)).map((skill) => (
                          <span
                            key={skill}
                            className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                          >
                            {skill}
                          </span>
                        ))}
                        {candidate.skills.length > 4 && (
                          <button
                            type="button"
                            onClick={() => toggleExpandSkills(candidate.id)}
                            className="rounded bg-slate-200/80 hover:bg-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 transition cursor-pointer"
                            title={expandedSkillIds.has(candidate.id) ? 'Thu gọn kỹ năng' : candidate.skills.slice(4).join(', ')}
                          >
                            {expandedSkillIds.has(candidate.id) ? 'Thu gọn' : `+${candidate.skills.length - 4}`}
                          </button>
                        )}
                      </div>
                    </td>
                    {showMatchScore && <td className="px-4 py-3 text-center">{renderScoreBadge(candidate.matchScore)}</td>}
                    <td className="px-4 py-3 text-center">
                      {renderStatusBadge(candidate.extractionStatus, candidate.extractionMessage)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {!isAdmin && (candidate.extractionStatus === 'FAILED' || candidate.extractionStatus === 'WARNING') && (
                          <button
                            type="button"
                            disabled={reextractingId === candidate.id}
                            onClick={() => void handleReextract(candidate.id)}
                            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 bg-amber-50 px-2 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 disabled:opacity-50"
                            title="Thử lại trích xuất"
                          >
                            <RotateCcw className={`h-3 w-3 ${reextractingId === candidate.id ? 'animate-spin' : ''}`} />
                            <span>{reextractingId === candidate.id ? 'Đang đọc...' : 'Thử lại trích xuất'}</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            void openCandidateCvFile({
                              candidateId: candidate.id,
                              fileName: candidate.fileName,
                              userId: user?.id,
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 hover:text-blue-800 hover:underline"
                          title="Xem tệp CV gốc"
                        >
                          <ExternalLink className="h-3.5 w-3.5" />
                          <span>Xem CV</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isOnline}
                          onClick={() => setCandidateToDelete(candidate)}
                          className="p-1 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition disabled:opacity-40"
                          title={!isOnline ? 'Cần kết nối mạng để xóa ứng viên' : 'Xóa ứng viên'}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Pagination Footer */}
      {total > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-xs text-slate-500 bg-slate-50/30">
          <div className="flex flex-wrap items-center gap-3">
            <span>
              Hiển thị trang <strong className="text-slate-700">{page}</strong> / {totalPages} (Tổng số {total} ứng viên)
            </span>
            <label className="inline-flex items-center gap-1.5">
              <span>Mỗi trang:</span>
              <select
                aria-label="Số ứng viên mỗi trang"
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-slate-300 focus:border-blue-500 focus:outline-none"
              >
                <option value={10}>10</option>
                <option value={20}>20</option>
                <option value={50}>50</option>
              </select>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={page <= 1 || isLoading}
              onClick={() => onPageChange(page - 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Trước</span>
            </button>
            <button
              type="button"
              disabled={page >= totalPages || isLoading}
              onClick={() => onPageChange(page + 1)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 shadow-sm hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              <span>Sau</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Delete Cascade Confirmation Modal */}
      {isAdmin && <CandidateInsightDrawer
        isOpen={Boolean(detailCandidate)} candidate={detailCandidate} matchResult={null}
        onClose={closeDetail} onDeleteRequest={setCandidateToDelete} showHistory
        isLoading={detailLoading} error={detailError}
        onRetry={() => { if (detailCandidate) void openDetail(detailCandidate); }}
      />}
      <DeleteConfirmModal
        isOpen={Boolean(candidateToDelete)}
        onClose={() => setCandidateToDelete(null)}
        candidate={candidateToDelete}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
      />
    </div>
  );
};
