import React, { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { MatchingControlPanel } from '../features/matching/components/MatchingControlPanel';
import { MatchingConfirmModal } from '../features/matching/components/MatchingConfirmModal';
import { MatchingJobProgressPanel } from '../features/matching/components/MatchingJobProgressPanel';
import { MatchingResultsTable } from '../features/matching/components/MatchingResultsTable';
import { useMatching } from '../features/matching/hooks/useMatching';
import { useMatchingFeatureStore } from '../features/matching/store/matchingStore';
import { CandidateInsightDrawer } from '../components/dashboard/CandidateInsightDrawer';
import { DeleteConfirmModal } from '../components/dashboard/DeleteConfirmModal';
import { useSubscriptionStore } from '../features/subscription/subscriptionStore';
import { ComparisonExport } from '../features/matching/components/ComparisonExport';
import { useNetworkStore } from '../shared/offline/networkStore';

interface MatchingLocationState {
  selectedCandidateIds?: string[];
  jobId?: string;
}

export const MatchingPage: React.FC = () => {
  const location = useLocation();
  const navState = (location.state as MatchingLocationState | null) || null;

  const {
    jobs,
    selectableCandidates,
    selectedJob,
    selectedJobId,
    selectedCandidateIds,
    candidateSearch,
    onlyUnscored,
    matchingResults,
    scoredByCandidateId,
    isLoadingLeaderboard,
    isConfirmModalOpen,
    isRunning,
    activeJob,
    isCancellingJob,
    insightCandidate,
    insightMatchResult,
    insightSection,
    candidateToDelete,
    isDeleting,
    setSelectedJobId,
    toggleCandidateId,
    setCandidateSearch,
    setOnlyUnscored,
    handleSelectAllFiltered,
    clearSelection,
    openConfirmModal,
    closeConfirmModal,
    handleRunMatching,
    handleCancelJob,
    handleRetryFailedItems,
    handleResumeCancelledItems,
    dismissActiveJob,
    handleOpenInsight,
    handleCloseInsight,
    setCandidateToDelete,
    handleConfirmDeleteCandidate,
  } = useMatching(navState?.jobId, navState?.selectedCandidateIds);
  const { subscription, fetchSubscription, refreshBalance } = useSubscriptionStore();
  const isOnline = useNetworkStore((state) => state.isOnline);
  const prevRunning = useRef(false);

  useEffect(() => {
    if (navState?.selectedCandidateIds?.length || navState?.jobId) {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    }
  }, [navState]);

  useEffect(() => {
    if (isOnline) {
      void fetchSubscription();
    }
  }, [fetchSubscription, isOnline]);

  useEffect(() => {
    if (isOnline && prevRunning.current && !isRunning) {
      void refreshBalance();
    }
    prevRunning.current = isRunning;
  }, [isOnline, isRunning, refreshBalance]);

  useEffect(() => {
    if (isOnline && activeJob && ['COMPLETED', 'CANCELLED', 'FAILED'].includes(activeJob.status)) {
      void refreshBalance();
    }
  }, [isOnline, activeJob, refreshBalance]);

  useEffect(() => {
    if (subscription && selectedCandidateIds.length > subscription.maxCvPerCall) {
      useMatchingFeatureStore.getState().setSelectedCandidateIds(selectedCandidateIds.slice(0, subscription.maxCvPerCall));
    }
  }, [subscription?.maxCvPerCall, selectedCandidateIds]);

  const handleToggleCandidate = (candidateId: string) => {
    if (subscription?.maxCvPerCall === 1) {
      if (selectedCandidateIds.includes(candidateId)) {
        clearSelection();
      } else {
        useMatchingFeatureStore.getState().setSelectedCandidateIds([candidateId]);
      }
      return;
    }
    toggleCandidateId(candidateId);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">AI Matching Studio</h1>
        <p className="mt-1 text-sm text-slate-500">
          Đánh giá kỹ năng và số năm kinh nghiệm đã trích xuất theo Job Description bằng Google Gemini AI.
        </p>
      </div>

      {/* Bảng điều khiển Chọn JD & Chọn tập ứng viên */}
      <MatchingControlPanel
        jobs={jobs}
        selectedJob={selectedJob}
        selectedJobId={selectedJobId}
        selectableCandidates={selectableCandidates}
        selectedCandidateIds={selectedCandidateIds}
        scoredByCandidateId={scoredByCandidateId}
        candidateSearch={candidateSearch}
        onlyUnscored={onlyUnscored}
        isRunning={isRunning}
        isOnline={isOnline}
        plan={subscription?.name}
        remainingQuota={subscription?.remaining}
        maxCvPerCall={subscription?.maxCvPerCall}
        onSelectJob={setSelectedJobId}
        onToggleCandidate={handleToggleCandidate}
        onSearchChange={setCandidateSearch}
        onToggleOnlyUnscored={setOnlyUnscored}
        onSelectAllFiltered={handleSelectAllFiltered}
        onClearSelection={clearSelection}
        onOpenConfirm={openConfirmModal}
      />

      {activeJob && (
        <MatchingJobProgressPanel
          job={activeJob}
          isCancelling={isCancellingJob}
          isRetrying={isRunning}
          onCancel={() => void handleCancelJob()}
          onRetryFailed={() => void handleRetryFailedItems()}
          onResumeCancelled={() => void handleResumeCancelledItems()}
          onDismiss={dismissActiveJob}
        />
      )}

      {/* Bảng xếp hạng ứng viên theo JD */}
      <ComparisonExport jobId={selectedJobId} candidateIds={matchingResults.map((result) => result.candidateId)} plus={subscription?.name === 'PLUS'} />
      <MatchingResultsTable
        selectedJobId={selectedJobId}
        jobTitle={selectedJob?.title}
        results={matchingResults}
        isLoading={isLoadingLeaderboard}
        onOpenInsight={(result, section) => void handleOpenInsight(result, section)}
      />

      {/* Modal xác nhận chạy AI Matching (Luồng 4.1.3d) */}
      <MatchingConfirmModal
        isOpen={isConfirmModalOpen}
        isRunning={isRunning}
        selectedJob={selectedJob}
        selectedCandidateIds={selectedCandidateIds}
        scoredByCandidateId={scoredByCandidateId}
        onClose={closeConfirmModal}
        onConfirm={() => void handleRunMatching()}
      />

      {/* Drawer Chi tiết AI Insight với 2 cột tương phản Gestalt (Wireframe 4.2.3) */}
      <CandidateInsightDrawer
        isOpen={Boolean(insightCandidate)}
        onClose={handleCloseInsight}
        candidate={insightCandidate}
        matchResult={insightMatchResult}
        jobTitle={selectedJob?.title}
        plan={subscription?.name}
        initialSection={insightSection}
        onDeleteRequest={(candidate) => setCandidateToDelete(candidate)}
      />

      {/* Modal Xác nhận xóa ứng viên từ Drawer */}
      <DeleteConfirmModal
        isOpen={Boolean(candidateToDelete)}
        onClose={() => setCandidateToDelete(null)}
        candidate={candidateToDelete}
        onConfirm={handleConfirmDeleteCandidate}
        isDeleting={isDeleting}
      />
    </div>
  );
};

export default MatchingPage;
