import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Sparkles, X, ArrowRight, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { useCandidateFeatureStore } from '../store/candidateStore';
import { useAuthStore } from '../../auth/authStore';
import { useSubscriptionStore } from '../../subscription/subscriptionStore';
import { candidateApi } from '../api/candidateApi';
import { ConfirmDialog } from '../../../components/common/ConfirmDialog';
import { useNetworkStore } from '../../../shared/offline/networkStore';

interface FloatingActionBarProps {
  failedCandidateIds?: string[];
  onBulkDeleted?: () => void;
}

export const FloatingActionBar: React.FC<FloatingActionBarProps> = ({
  failedCandidateIds = [],
  onBulkDeleted,
}) => {
  const navigate = useNavigate();
  const { selectedCandidateIds, clearSelection, filter } = useCandidateFeatureStore();
  const user = useAuthStore((state) => state.user);
  const subscription = useSubscriptionStore((state) => state.subscription);
  const isOnline = useNetworkStore((state) => state.isOnline);
  const isFreePlan = subscription?.maxCvPerCall === 1;
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  if (selectedCandidateIds.length === 0) {
    return null;
  }

  const failedSet = new Set(failedCandidateIds);
  const readableSelectedIds = selectedCandidateIds.filter((id) => !failedSet.has(id));

  const handleGoToMatching = () => {
    if (readableSelectedIds.length === 0) {
      toast.error('Các hồ sơ đã chọn bị lỗi trích xuất, không thể đưa vào AI Matching.');
      return;
    }
    if (isFreePlan && readableSelectedIds.length > 1) {
      toast.error('Gói FREE chỉ chấm điểm từng CV đơn lẻ. Vui lòng giữ lại 1 ứng viên.');
      return;
    }
    navigate('/matching', {
      state: {
        selectedCandidateIds: readableSelectedIds,
        jobId: filter.jobId,
      },
    });
  };

  const handleBulkDeleteConfirm = async () => {
    if (!isOnline) {
      toast.error('Cần kết nối mạng để xóa hồ sơ ứng viên.');
      return;
    }
    if (isDeleting || selectedCandidateIds.length === 0) return;
    setIsDeleting(true);
    try {
      const res = await candidateApi.bulkDelete(selectedCandidateIds);
      toast.success(res.message || `Đã xóa ${selectedCandidateIds.length} hồ sơ ứng viên`);
      setConfirmBulkDelete(false);
      clearSelection();
      onBulkDeleted?.();
    } catch {
      // Lỗi hiển thị qua httpClient interceptor
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <>
      <div className="fixed bottom-20 md:bottom-6 left-1/2 z-40 -translate-x-1/2 max-w-[calc(100vw-1.5rem)] animate-in fade-in slide-in-from-bottom-4 duration-200">
        <div className="flex flex-wrap items-center justify-center gap-2 sm:gap-4 rounded-2xl border border-slate-700/80 bg-slate-900/95 px-3.5 sm:px-5 py-2.5 sm:py-3 text-white shadow-2xl backdrop-blur-md">
          <div className="flex items-center gap-2">
            <span className="flex h-6 min-w-6 items-center justify-center rounded-full bg-blue-600 px-2 text-xs font-bold text-white">
              {selectedCandidateIds.length}
            </span>
            <span className="hidden sm:inline text-sm font-medium text-slate-100">
              Đã chọn <strong className="text-white">{selectedCandidateIds.length}</strong> ứng viên
            </span>
            <span className="sm:hidden text-xs font-medium text-slate-100">Đã chọn</span>
          </div>

          <div className="hidden sm:block h-4 w-px bg-slate-700" />

          <button
            type="button"
            onClick={clearSelection}
            disabled={isDeleting}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-lg px-2 sm:px-2.5 py-1.5 text-xs font-medium text-slate-300 transition hover:bg-slate-800 hover:text-white disabled:opacity-50"
          >
            <X className="h-3.5 w-3.5" />
            <span>Bỏ chọn</span>
          </button>

          {user?.role !== 'ADMIN' && (
            <>
              <button
                type="button"
                onClick={() => setConfirmBulkDelete(true)}
                disabled={isDeleting || !isOnline}
                title={!isOnline ? 'Cần kết nối mạng để xóa hồ sơ' : undefined}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-rose-500/40 bg-rose-500/15 px-3 sm:px-3.5 py-2 text-xs font-semibold text-rose-200 transition hover:bg-rose-600 hover:text-white disabled:opacity-50"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Xóa ({selectedCandidateIds.length})</span>
              </button>

              <button
                type="button"
                onClick={handleGoToMatching}
                disabled={isDeleting}
                className="inline-flex min-h-[40px] items-center gap-1.5 sm:gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 px-3 sm:px-4 py-2 text-xs font-semibold text-white shadow-md shadow-blue-500/20 transition hover:from-blue-500 hover:to-indigo-500 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-300" />
                <span>{isFreePlan ? 'Chấm điểm (FREE)' : 'Chạy AI Matching'}</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {confirmBulkDelete && (
        <ConfirmDialog
          title={`Xóa ${selectedCandidateIds.length} hồ sơ ứng viên?`}
          description={`Thao tác này sẽ xóa vĩnh viễn ${selectedCandidateIds.length} hồ sơ CV đã chọn, tệp lưu trữ trên hệ thống và toàn bộ kết quả đánh giá AI liên quan. Không thể hoàn tác.`}
          confirmText="Xác nhận xóa tất cả"
          busy={isDeleting}
          onCancel={() => setConfirmBulkDelete(false)}
          onConfirm={() => void handleBulkDeleteConfirm()}
        />
      )}
    </>
  );
};
