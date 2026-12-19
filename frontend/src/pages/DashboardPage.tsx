import React, { useEffect, useState, useMemo } from 'react';
import {
  Briefcase,
  Users,
  Sparkles,
  Trophy,
  ArrowRight,
  TrendingUp,
  Search,
  RefreshCw,
  PlusCircle,
  CheckCircle2,
  Eye,
  Trash2,
} from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { jobApi } from '../services/jobApi';
import { candidateApi } from '../services/candidateApi';
import { matchingApi } from '../services/matchingApi';
import { JobDescription, Candidate, MatchResult, JobStats, DashboardStats } from '../types';
import { dashboardApi } from '../services/dashboardApi';
import { ScoreDistributionChart } from '../components/dashboard/ScoreDistributionChart';
import { CandidateInsightDrawer } from '../components/dashboard/CandidateInsightDrawer';
import { DeleteConfirmModal } from '../components/dashboard/DeleteConfirmModal';
import { ComparisonExport } from '../features/matching/components/ComparisonExport';
import { useSubscriptionStore } from '../features/subscription/subscriptionStore';
import { useSafeAuth } from '../features/auth/useSafeAuth';
import { useIsMobileViewport } from '../shared/hooks/useIsMobileViewport';
import { useNetworkStore } from '../shared/offline/networkStore';
import { offlineDb } from '../shared/offline/offlineDb';
import { normalizeForSearchClient } from '../shared/offline/normalizeVi';
import { isNetworkOfflineError } from '../shared/platform/runtime';
import toast from 'react-hot-toast';

const DASHBOARD_JOB_STORAGE_KEY = 'mikiricv:dashboard-job-id';

export const DashboardPage: React.FC = () => {
  const { user } = useSafeAuth();
  const isMobile = useIsMobileViewport();
  const isOnline = useNetworkStore((state) => state.isOnline);
  const [searchParams, setSearchParams] = useSearchParams();
  // Global Data State
  const [jobs, setJobs] = useState<JobDescription[]>([]);
  const [candidates, setCandidates] = useState<Candidate[]>([]);
  const [selectedJobId, setSelectedJobId] = useState<string>(() => {
    const fromUrl = searchParams.get('jobId');
    if (fromUrl) return fromUrl;
    try {
      return window.sessionStorage.getItem(DASHBOARD_JOB_STORAGE_KEY) || '';
    } catch {
      return '';
    }
  });
  const [selectedJobLeaderboard, setSelectedJobLeaderboard] = useState<MatchResult[]>([]);
  const [dashboardStats, setDashboardStats] = useState<DashboardStats | null>(null);
  const [currentJobStats, setCurrentJobStats] = useState<JobStats | null>(null);
  const subscription = useSubscriptionStore((state) => state.subscription);

  // UI & Loading State
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [activeTab, setActiveTab] = useState<'leaderboard' | 'allCandidates'>('leaderboard');
  const [candidateSearchQuery, setCandidateSearchQuery] = useState('');
  const [allCandidatesPage, setAllCandidatesPage] = useState(1);
  const [allCandidatesPageSize, setAllCandidatesPageSize] = useState(20);
  const [expandedMatchSkillIds, setExpandedMatchSkillIds] = useState<Set<string>>(new Set());
  const [expandedDirectorySkillIds, setExpandedDirectorySkillIds] = useState<Set<string>>(new Set());

  // Drawer & Modal State
  const [selectedCandidateForDrawer, setSelectedCandidateForDrawer] = useState<Candidate | null>(null);
  const [selectedMatchForDrawer, setSelectedMatchForDrawer] = useState<MatchResult | null>(null);
  const [drawerSection, setDrawerSection] = useState<'overview' | 'score' | 'skills'>('overview');
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  const [candidateToDelete, setCandidateToDelete] = useState<Candidate | null>(null);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // Load Initial Dashboard Data
  const loadDashboardData = async () => {
    try {
      const [jobsData, pageData, statsData] = await Promise.all([
        jobApi.getAll(),
        candidateApi.getPage(1, 50).catch(() => ({ data: [] as Candidate[], total: 0, page: 1, limit: 50 })),
        dashboardApi.getStats().catch(() => null),
      ]);
      const candidatesData = pageData.data;
      setJobs(jobsData);
      setCandidates(candidatesData);
      if (statsData) {
        setDashboardStats(statsData);
      }
      if (user?.id) {
        void offlineDb.saveJobs(user.id, jobsData);
        if (candidatesData.length > 0) {
          void offlineDb.saveCandidates(user.id, candidatesData as never[], pageData.total || candidatesData.length);
        }
        if (statsData) {
          void offlineDb.saveDashboardStats(user.id, statsData);
        }
      }

      if (jobsData.length > 0) {
        let savedJobId = selectedJobId;
        if (!savedJobId) {
          try {
            savedJobId = window.sessionStorage.getItem(DASHBOARD_JOB_STORAGE_KEY) || '';
          } catch {
            savedJobId = '';
          }
        }
        const matchedJob = jobsData.find((j) => j.id === savedJobId);
        const targetJobId = matchedJob ? matchedJob.id : jobsData[0].id;
        setSelectedJobId(targetJobId);
        try {
          window.sessionStorage.setItem(DASHBOARD_JOB_STORAGE_KEY, targetJobId);
        } catch {
          // Ignore storage error
        }
        void loadJobLeaderboard(targetJobId);
      }
    } catch (err) {
      if (isNetworkOfflineError(err) && user?.id) {
        const [cachedJobs, cachedCandidates, cachedStats] = await Promise.all([
          offlineDb.getJobs(user.id),
          offlineDb.getCandidates(user.id),
          offlineDb.getDashboardStats(user.id),
        ]);
        const jobsList = cachedJobs?.jobs ?? [];
        setJobs(jobsList);
        setCandidates((cachedCandidates?.items ?? []) as unknown as Candidate[]);
        if (cachedStats?.stats) setDashboardStats(cachedStats.stats);
        if (jobsList.length > 0) {
          const matchedJob = jobsList.find((j) => j.id === selectedJobId);
          const targetJobId = matchedJob ? matchedJob.id : jobsList[0].id;
          setSelectedJobId(targetJobId);
          void loadJobLeaderboard(targetJobId);
        }
      } else {
        console.error('Lỗi khi tải dữ liệu dashboard:', err);
      }
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadDashboardData();
  }, []);

  // Tải bảng xếp hạng và thống kê cho một JD cụ thể
  const loadJobLeaderboard = async (jobId: string) => {
    if (!jobId) {
      setSelectedJobLeaderboard([]);
      setCurrentJobStats(null);
      return;
    }
    try {
      const [leaderboardRes, statsRes] = await Promise.all([
        matchingApi.getLeaderboard(jobId).catch(() => null),
        jobApi.getStats(jobId).catch(() => null),
      ]);

      if (leaderboardRes && leaderboardRes.matchResults) {
        setSelectedJobLeaderboard(leaderboardRes.matchResults);
        if (user?.id) void offlineDb.saveLeaderboard(user.id, jobId, leaderboardRes.matchResults);
      } else if (user?.id && !isOnline) {
        const cachedBoard = await offlineDb.getLeaderboard(user.id, jobId);
        setSelectedJobLeaderboard(cachedBoard?.results ?? []);
      } else {
        setSelectedJobLeaderboard([]);
      }

      if (statsRes) {
        setCurrentJobStats(statsRes);
        if (user?.id) void offlineDb.saveJobStats(user.id, jobId, statsRes);
      } else if (user?.id && !isOnline) {
        const cachedJobs = await offlineDb.getJobs(user.id);
        setCurrentJobStats(cachedJobs?.statsByJobId?.[jobId] ?? null);
      } else {
        setCurrentJobStats(null);
      }
    } catch (err) {
      if (user?.id) {
        const cachedBoard = await offlineDb.getLeaderboard(user.id, jobId);
        if (cachedBoard) {
          setSelectedJobLeaderboard(cachedBoard.results);
          return;
        }
      }
      console.error('Lỗi khi tải leaderboard:', err);
      setSelectedJobLeaderboard([]);
      setCurrentJobStats(null);
    }
  };

  const handleSelectJob = (jobId: string) => {
    setSelectedJobId(jobId);
    try {
      if (jobId) window.sessionStorage.setItem(DASHBOARD_JOB_STORAGE_KEY, jobId);
      else window.sessionStorage.removeItem(DASHBOARD_JOB_STORAGE_KEY);
    } catch {
      // Ignore storage error
    }
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (jobId) next.set('jobId', jobId);
      else next.delete('jobId');
      return next;
    }, { replace: true });
    loadJobLeaderboard(jobId);
  };

  const handleRefresh = async () => {
    setIsRefreshing(true);
    await loadDashboardData();
    if (selectedJobId) {
      await loadJobLeaderboard(selectedJobId);
    }
    toast.success('Dữ liệu đã được làm mới');
  };

  // Tính toán số liệu thống kê toàn hệ thống (ưu tiên dùng API BE /api/dashboard/stats)
  const systemStats = useMemo(() => {
    if (dashboardStats) {
      return {
        totalJobs: dashboardStats.totalJobs,
        totalCandidates: dashboardStats.totalCandidates,
        totalMatches: dashboardStats.totalMatches,
        highRate: dashboardStats.qualifiedRate,
      };
    }

    const totalJobs = jobs.length;
    const totalCandidates = candidates.length;

    let totalMatches = 0;
    let highMatches = 0; // >= 70 điểm

    candidates.forEach((c) => {
      if (c.matchResults && c.matchResults.length > 0) {
        totalMatches += c.matchResults.length;
        c.matchResults.forEach((m) => {
          if (m.score >= 70) highMatches++;
        });
      }
    });

    const highRate = totalMatches > 0 ? Math.round((highMatches / totalMatches) * 100) : 0;

    return {
      totalJobs,
      totalCandidates,
      totalMatches,
      highRate,
    };
  }, [jobs, candidates, dashboardStats]);

  // JD đang được chọn
  const currentJob = useMemo(() => {
    return jobs.find((j) => j.id === selectedJobId) || null;
  }, [jobs, selectedJobId]);

  // Lọc danh sách ứng viên (Directory tab) — chuẩn hóa tiếng Việt không dấu
  const filteredCandidates = useMemo(() => {
    const q = normalizeForSearchClient(candidateSearchQuery);
    if (!q) return candidates;
    return candidates.filter(
      (c) =>
        normalizeForSearchClient(c.fullName).includes(q) ||
        Boolean(c.email && normalizeForSearchClient(c.email).includes(q)) ||
        c.skills.some((s) => normalizeForSearchClient(s).includes(q))
    );
  }, [candidates, candidateSearchQuery]);

  const allCandidatesTotalPages = Math.max(1, Math.ceil(filteredCandidates.length / allCandidatesPageSize));
  const paginatedCandidates = useMemo(() => {
    const safePage = Math.min(allCandidatesPage, allCandidatesTotalPages);
    const start = (safePage - 1) * allCandidatesPageSize;
    return filteredCandidates.slice(start, start + allCandidatesPageSize);
  }, [filteredCandidates, allCandidatesPage, allCandidatesPageSize, allCandidatesTotalPages]);

  const toggleMatchSkillsExpand = (id: string) => {
    setExpandedMatchSkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleDirectorySkillsExpand = (id: string) => {
    setExpandedDirectorySkillIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  // Mở Drawer AI Insight
  const handleOpenInsight = async (
    matchResult: MatchResult,
    section: 'overview' | 'score' | 'skills' = 'overview',
  ) => {
    setDrawerSection(section);
    setSelectedMatchForDrawer(matchResult);

    // Ưu tiên nạp candidate chi tiết kèm matchResults qua API để có thông tin đầy đủ nhất
      if (matchResult.candidateId) {
        try {
          const fullCandidate = await candidateApi.getById(matchResult.candidateId);
          setSelectedCandidateForDrawer(fullCandidate || matchResult.candidate || null);
        } catch {
          if (user?.id) {
            const pinned = await offlineDb.getPinnedCv(user.id, matchResult.candidateId);
            setSelectedCandidateForDrawer(pinned?.candidate || matchResult.candidate || null);
          } else {
            setSelectedCandidateForDrawer(matchResult.candidate || null);
          }
        }
      } else {
      setSelectedCandidateForDrawer(matchResult.candidate || null);
    }
    setIsDrawerOpen(true);
  };

  // Mở Drawer từ danh sách Candidate toàn cục
  const handleOpenCandidateDetails = (candidate: Candidate) => {
    // Tìm matchResult tương ứng với JD đang chọn nếu có
    const match = selectedJobLeaderboard.find((m) => m.candidateId === candidate.id) || null;
    setDrawerSection('overview');
    setSelectedCandidateForDrawer(candidate);
    setSelectedMatchForDrawer(match);
    setIsDrawerOpen(true);
  };

  // Xóa ứng viên
  const handleRequestDelete = (candidate: Candidate) => {
    setCandidateToDelete(candidate);
    setIsDeleteModalOpen(true);
  };

  const handleConfirmDelete = async () => {
    if (!candidateToDelete) return;
    setIsDeleting(true);
    try {
      await candidateApi.delete(candidateToDelete.id);
      toast.success(`Đã xóa vĩnh viễn ứng viên ${candidateToDelete.fullName}`);

      // Cập nhật lại UI sau xóa cascade
      setCandidates((prev) => prev.filter((c) => c.id !== candidateToDelete.id));
      setSelectedJobLeaderboard((prev) =>
        prev.filter((m) => m.candidateId !== candidateToDelete.id)
      );

      // Đóng modal & drawer nếu đang mở ứng viên đó
      setIsDeleteModalOpen(false);
      setCandidateToDelete(null);
      if (selectedCandidateForDrawer?.id === candidateToDelete.id) {
        setIsDrawerOpen(false);
      }
    } catch {
      toast.error('Xóa ứng viên thất bại. Vui lòng thử lại.');
    } finally {
      setIsDeleting(false);
    }
  };

  // Helper hiển thị badge điểm số theo 3 ngưỡng (🟢 >= 80, 🟡 50-79, 🔴 < 50)
  const renderScoreBadge = (score: number) => {
    if (score >= 80) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          {score}/100 - Rất phù hợp
        </span>
      );
    }
    if (score >= 50) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-amber-50 text-amber-700 border border-amber-200 shadow-2xs">
          <span className="w-2 h-2 rounded-full bg-amber-500" />
          {score}/100 - Khá phù hợp
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-50 text-rose-700 border border-rose-200 shadow-2xs">
        <span className="w-2 h-2 rounded-full bg-rose-500" />
        {score}/100 - Cần cân nhắc
      </span>
    );
  };

  // Helper hiển thị thứ hạng huy chương
  const renderRank = (index: number) => {
    if (index === 0) {
      return (
        <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-0.5 h-7 min-w-[2.25rem] px-2 rounded-xl bg-amber-100 text-amber-800 font-extrabold text-xs shadow-2xs border border-amber-300">
          🥇 1
        </span>
      );
    }
    if (index === 1) {
      return (
        <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-0.5 h-7 min-w-[2.25rem] px-2 rounded-xl bg-slate-200 text-slate-800 font-extrabold text-xs shadow-2xs border border-slate-300">
          🥈 2
        </span>
      );
    }
    if (index === 2) {
      return (
        <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center gap-0.5 h-7 min-w-[2.25rem] px-2 rounded-xl bg-amber-700/20 text-amber-900 font-extrabold text-xs shadow-2xs border border-amber-600/30">
          🥉 3
        </span>
      );
    }
    return (
      <span className="inline-flex shrink-0 whitespace-nowrap items-center justify-center h-7 min-w-[2.25rem] px-2 rounded-xl bg-slate-100 text-slate-600 font-bold text-xs">
        #{index + 1}
      </span>
    );
  };

  return (
    <div className="space-y-8 pb-12">
      {/* 1. Hero Banner with Real-time Status */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-r from-blue-700 via-indigo-700 to-purple-800 p-8 text-white shadow-xl">
        <div className="relative z-10 max-w-4xl lg:max-w-5xl space-y-4">
          <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur-md border border-white/20">
            <Sparkles className="w-3.5 h-3.5 text-amber-300" />
            <span>Bảng điều khiển & Xếp hạng tuyển dụng</span>
          </div>

          <h1 className="text-3xl sm:text-4xl font-black tracking-tight text-white">
            Trung tâm Bảng điều khiển Tuyển dụng
          </h1>

          <p className="text-blue-100 text-sm sm:text-base leading-relaxed">
            Phân tích chuyên sâu kết quả sàng lọc hai tầng: Tổng hợp số liệu hồ sơ, theo dõi biểu đồ phân bố điểm số và khám phá chi tiết nhận xét AI Gemini cho từng ứng viên.
          </p>

          <div className="pt-2 flex flex-wrap items-center gap-3">
            <Link
              to="/matching"
              className="inline-flex items-center gap-2 bg-white text-blue-700 font-bold px-5 py-2.5 rounded-xl text-sm shadow-md hover:bg-blue-50 transition transform hover:-translate-y-0.5"
            >
              <span>Chạy đối soát AI Matching</span>
            </Link>

            <Link
              to="/candidates"
              className="inline-flex items-center gap-2 bg-white/15 hover:bg-white/25 text-white font-semibold px-4 py-2.5 rounded-xl text-sm backdrop-blur-md transition border border-white/20"
            >
              <Users className="w-4 h-4" />
              <span>Tải lên thêm CV</span>
            </Link>

            <button
              onClick={handleRefresh}
              disabled={isRefreshing}
              className="inline-flex items-center gap-2 bg-black/20 hover:bg-black/30 text-white font-medium px-3.5 py-2.5 rounded-xl text-sm backdrop-blur-md transition border border-white/10"
              title="Làm mới toàn bộ dữ liệu"
            >
              <RefreshCw className={`w-4 h-4 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Làm mới</span>
            </button>
          </div>
        </div>

        {/* Decorative background glows */}
        <div className="absolute -right-16 -bottom-16 w-80 h-80 bg-blue-400/20 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute right-40 -top-10 w-60 h-60 bg-purple-500/20 rounded-full blur-2xl pointer-events-none" />
      </div>

      {/* 2. Executive KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
        {/* Card 1: Vị trí tuyển dụng */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Vị trí Tuyển dụng
            </span>
            <div className="p-2.5 rounded-xl bg-blue-50 text-blue-600">
              <Briefcase className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-800">
              {isLoading ? '...' : systemStats.totalJobs}
            </span>
            <span className="text-xs text-slate-400">Job Descriptions</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link to="/jobs" className="text-blue-600 font-semibold hover:underline inline-flex items-center gap-1">
              Quản lý JD <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Card 2: Hồ sơ ứng viên */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Hồ sơ Ứng viên
            </span>
            <div className="p-2.5 rounded-xl bg-purple-50 text-purple-600">
              <Users className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-800">
              {isLoading ? '...' : systemStats.totalCandidates}
            </span>
            <span className="text-xs text-slate-400">CV đã lưu trữ</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link to="/candidates" className="text-purple-600 font-semibold hover:underline inline-flex items-center gap-1">
              Xem toàn bộ CV <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Card 3: Lượt đánh giá AI */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Lượt chấm điểm AI
            </span>
            <div className="p-2.5 rounded-xl bg-amber-50 text-amber-600">
              <Sparkles className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-slate-800">
              {isLoading ? '...' : systemStats.totalMatches}
            </span>
            <span className="text-xs text-slate-400">kết quả matching</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <Link to="/matching" className="text-amber-600 font-semibold hover:underline inline-flex items-center gap-1">
              Chạy AI Studio <ArrowRight className="w-3 h-3" />
            </Link>
          </div>
        </div>

        {/* Card 4: Tỷ lệ ứng viên đạt chuẩn */}
        <div className="glass-panel p-5 rounded-2xl border border-slate-200 shadow-xs hover:shadow-md transition bg-white flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
              Tỷ lệ đạt chuẩn (≥70đ)
            </span>
            <div className="p-2.5 rounded-xl bg-emerald-50 text-emerald-600">
              <TrendingUp className="w-5 h-5" />
            </div>
          </div>
          <div className="mt-4 flex items-baseline gap-2">
            <span className="text-3xl font-extrabold text-emerald-600">
              {isLoading ? '...' : `${systemStats.highRate}%`}
            </span>
            <span className="text-xs text-slate-400">trên tổng lượt đối soát</span>
          </div>
          <div className="mt-3 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
            <span className="text-slate-500 inline-flex items-center gap-1">
              <CheckCircle2 className="w-3 h-3 text-emerald-500" />
              Sàng lọc Gemini AI
            </span>
          </div>
        </div>
      </div>

      {/* 3. Main Section: Job Selector & Analytics + Leaderboard */}
      <div className="space-y-6">
        {/* Navigation Tabs & Controls */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveTab('leaderboard')}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 ${
                activeTab === 'leaderboard'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Trophy className="w-4 h-4" />
              <span>Bảng xếp hạng theo Vị trí</span>
            </button>
            <button
              onClick={() => setActiveTab('allCandidates')}
              className={`px-4 py-2 rounded-xl text-sm font-bold transition flex items-center gap-2 ${
                activeTab === 'allCandidates'
                  ? 'bg-blue-600 text-white shadow-sm'
                  : 'bg-white text-slate-600 hover:bg-slate-100 border border-slate-200'
              }`}
            >
              <Users className="w-4 h-4" />
              <span>Danh mục Toàn bộ Ứng viên</span>
            </button>
          </div>

          {/* Job Selector Dropdown when in Leaderboard tab */}
          {activeTab === 'leaderboard' && (
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-500 whitespace-nowrap">
                Chọn vị trí:
              </span>
              <select
                value={selectedJobId}
                onChange={(e) => handleSelectJob(e.target.value)}
                className="bg-white border border-slate-300 text-slate-800 text-xs sm:text-sm rounded-xl px-3 py-2 font-medium focus:ring-2 focus:ring-blue-500 focus:outline-hidden shadow-2xs min-w-[220px]"
              >
                {jobs.length === 0 ? (
                  <option value="">Chưa có vị trí tuyển dụng</option>
                ) : (
                  jobs.map((job) => (
                    <option key={job.id} value={job.id}>
                      {job.title} ({job._count?.matchResults || job.matchResults?.length || 0} đã chấm)
                    </option>
                  ))
                )}
              </select>
            </div>
          )}
        </div>

        {/* ================= TAB 1: LEADERBOARD & RECHARTS DISTRIBUTION ================= */}
        {activeTab === 'leaderboard' && (
          <div className="space-y-6">
            {jobs.length === 0 ? (
              /* Empty state: No Jobs created yet */
              <div className="glass-panel p-12 text-center rounded-3xl border border-slate-200 space-y-4">
                <div className="w-16 h-16 mx-auto bg-blue-50 text-blue-600 rounded-2xl flex items-center justify-center">
                  <Briefcase className="w-8 h-8" />
                </div>
                <h3 className="text-lg font-bold text-slate-800">
                  Chưa có Job Description nào trong hệ thống
                </h3>
                <p className="text-xs sm:text-sm text-slate-500 max-w-md mx-auto">
                  Biểu đồ phân tích điểm số sẽ hiển thị khi có dữ liệu vị trí tuyển dụng và kết quả đánh giá.
                </p>
                <div className="pt-2">
                  <Link
                    to="/jobs"
                    className="inline-flex items-center gap-2 px-5 py-2.5 bg-blue-600 text-white rounded-xl text-sm font-semibold shadow-sm hover:bg-blue-700 transition"
                  >
                    <PlusCircle className="w-4 h-4" />
                    <span>Tạo Job Description mới</span>
                  </Link>
                </div>
              </div>
            ) : !currentJob ? (
              <div className="glass-panel p-8 text-center rounded-2xl border border-slate-200 text-slate-500 text-sm">
                Vui lòng chọn một vị trí tuyển dụng từ menu trên để xem bảng xếp hạng.
              </div>
            ) : (
              <>
                {/* Job Context Overview Badge */}
                <div className="p-5 rounded-2xl bg-gradient-to-r from-blue-50/90 via-white to-indigo-50/70 border border-blue-200/80 text-slate-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-xs">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs uppercase tracking-wider text-blue-700 font-bold">
                        Bảng xếp hạng chi tiết
                      </span>
                      <span className="text-xs bg-blue-100/80 text-blue-800 border border-blue-200/70 px-2.5 py-0.5 rounded-full font-semibold">
                        {currentJob.minExperience} năm KN tối thiểu
                      </span>
                    </div>
                    <h2 className="text-xl font-extrabold text-slate-900">
                      {currentJob.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-medium text-slate-500">Kỹ năng yêu cầu:</span>
                    {currentJob.requiredSkills.map((skill, idx) => (
                      <span
                        key={idx}
                        className="text-xs px-2.5 py-1 bg-white text-blue-700 border border-blue-200 rounded-lg font-medium shadow-2xs"
                      >
                        {skill}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Score Distribution Chart (Recharts 4 buckets - FR5.5) */}
                <ScoreDistributionChart
                  matchResults={selectedJobLeaderboard}
                  jobTitle={currentJob.title}
                  jobStats={currentJobStats}
                />

                {/* Leaderboard Table (FR5.2 & Wireframe 4.2.4) */}
                <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xs bg-white">
                  <div className="p-5 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-slate-50/50">
                    <div>
                      <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-amber-500" />
                        <span>Bảng Xếp Hạng Ứng Viên (Leaderboard)</span>
                      </h3>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Sắp xếp theo Điểm AI Gemini giảm dần • Hiển thị đối chiếu kỹ năng nhanh
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <ComparisonExport
                        jobId={selectedJobId}
                        candidateIds={selectedJobLeaderboard.map((m) => m.candidateId)}
                        plus={subscription?.name === 'PLUS'}
                      />
                      <Link
                        to="/matching"
                        state={{ jobId: selectedJobId }}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-blue-50 text-blue-700 hover:bg-blue-100 rounded-xl text-xs font-semibold transition"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-blue-600" />
                        <span>Chấm điểm thêm ứng viên</span>
                      </Link>
                    </div>
                  </div>

                  {selectedJobLeaderboard.length === 0 ? (
                    /* Empty state for this job */
                    <div className="p-12 text-center space-y-3">
                      <div className="w-12 h-12 mx-auto bg-amber-50 text-amber-600 rounded-2xl flex items-center justify-center">
                        <Sparkles className="w-6 h-6" />
                      </div>
                      <h4 className="font-bold text-slate-700 text-sm">
                        Chưa có ứng viên nào được chấm điểm cho vị trí này
                      </h4>
                      <p className="text-xs text-slate-500 max-w-sm mx-auto">
                        Hãy chọn các hồ sơ ứng viên phù hợp trong danh mục và chạy đánh giá với Google Gemini AI để xem bảng xếp hạng.
                      </p>
                      <div className="pt-2">
                        <Link
                          to="/matching"
                          state={{ jobId: selectedJobId }}
                          className="inline-flex items-center gap-2 px-4 py-2 bg-blue-600 text-white rounded-xl text-xs font-semibold shadow-sm hover:bg-blue-700 transition"
                        >
                          Chạy AI Matching ngay
                        </Link>
                      </div>
                    </div>
                  ) : isMobile ? (
                    <div className="divide-y divide-slate-100">
                      {selectedJobLeaderboard.map((item, idx) => {
                        const cand = item.candidate;
                        const skillsExpanded = expandedMatchSkillIds.has(item.id);
                        const matchedList = skillsExpanded ? (item.matchedSkills || []) : (item.matchedSkills || []).slice(0, 3);
                        const missingList = skillsExpanded ? (item.missingSkills || []) : (item.missingSkills || []).slice(0, 2);
                        const hasHiddenSkills =
                          (item.matchedSkills?.length || 0) > 3 || (item.missingSkills?.length || 0) > 2;
                        return (
                          <div
                            key={item.id}
                            onClick={() => void handleOpenInsight(item, 'overview')}
                            className="space-y-2.5 p-4 transition active:bg-blue-50/40"
                          >
                            <div className="flex items-start justify-between gap-2">
                              <div className="flex items-center gap-2 min-w-0">
                                {renderRank(idx)}
                                <div className="min-w-0">
                                  <div className="truncate font-bold text-slate-900">
                                    {cand?.fullName || 'Chưa rõ tên'}
                                  </div>
                                  <div className="truncate text-xs text-slate-400">
                                    {cand?.yearsOfExperience || 0} năm KN {cand?.email ? `· ${cand.email}` : ''}
                                  </div>
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleOpenInsight(item, 'score');
                                }}
                                className="shrink-0 rounded-full transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-blue-400"
                                title="Xem chi tiết điểm số & 6 nhóm tiêu chí"
                              >
                                {renderScoreBadge(item.score)}
                              </button>
                            </div>
                            {(matchedList.length > 0 || missingList.length > 0) && (
                              <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                {matchedList.map((s, sIdx) => (
                                  <button
                                    key={`m-${sIdx}`}
                                    type="button"
                                    onClick={() => void handleOpenInsight(item, 'skills')}
                                    className="px-1.5 py-0.5 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded text-[11px] font-medium"
                                  >
                                    ✓ {s}
                                  </button>
                                ))}
                                {missingList.map((s, sIdx) => (
                                  <button
                                    key={`x-${sIdx}`}
                                    type="button"
                                    onClick={() => void handleOpenInsight(item, 'skills')}
                                    className="px-1.5 py-0.5 bg-rose-50 text-rose-700 border border-rose-200 rounded text-[11px] font-medium"
                                  >
                                    ✕ {s}
                                  </button>
                                ))}
                                {hasHiddenSkills && (
                                  <button
                                    type="button"
                                    onClick={() => toggleMatchSkillsExpand(item.id)}
                                    className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                                  >
                                    {skillsExpanded ? 'Thu gọn' : '+'}
                                  </button>
                                )}
                              </div>
                            )}
                            <div className="flex items-center justify-end gap-2" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => void handleOpenInsight(item, 'overview')}
                                className="inline-flex min-h-[36px] items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs font-semibold"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>Chi tiết</span>
                              </button>
                              {cand && (
                                <button
                                  disabled={!isOnline}
                                  onClick={() => handleRequestDelete(cand)}
                                  className="p-2 text-slate-400 hover:text-rose-600 rounded-lg disabled:opacity-40"
                                  title="Xóa ứng viên"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-left text-sm text-slate-600">
                        <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-400 font-semibold border-b border-slate-100">
                          <tr>
                            <th className="py-3.5 px-4 w-14 text-center">Hạng</th>
                            <th className="py-3.5 px-4">Ứng viên & Liên hệ</th>
                            <th className="py-3.5 px-4">Kinh nghiệm</th>
                            <th className="py-3.5 px-4">Kỹ năng khớp / thiếu</th>
                            <th className="py-3.5 px-4 text-center">Điểm AI & Xếp loại</th>
                            <th className="py-3.5 px-4 text-right">Thao tác</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 font-normal">
                          {selectedJobLeaderboard.map((item, idx) => {
                            const cand = item.candidate;
                            const skillsExpanded = expandedMatchSkillIds.has(item.id);
                            const matchedList = skillsExpanded ? (item.matchedSkills || []) : (item.matchedSkills || []).slice(0, 3);
                            const missingList = skillsExpanded ? (item.missingSkills || []) : (item.missingSkills || []).slice(0, 2);
                            const hasHiddenSkills =
                              (item.matchedSkills?.length || 0) > 3 || (item.missingSkills?.length || 0) > 2;
                            return (
                              <tr
                                key={item.id}
                                className="hover:bg-blue-50/40 transition-colors group cursor-pointer"
                                onClick={() => void handleOpenInsight(item, 'overview')}
                              >
                                {/* Rank */}
                                <td className="py-4 px-4 text-center">
                                  {renderRank(idx)}
                                </td>

                                {/* Candidate Details */}
                                <td className="py-4 px-4">
                                  <div className="space-y-0.5">
                                    <div className="font-bold text-slate-900 group-hover:text-blue-600 transition flex items-center gap-1.5">
                                      <span>{cand?.fullName || 'Chưa rõ tên'}</span>
                                    </div>
                                    <div className="text-xs text-slate-400 flex items-center gap-2">
                                      <span>{cand?.email || 'N/A'}</span>
                                      {cand?.phone && (
                                        <>
                                          <span>•</span>
                                          <span>{cand.phone}</span>
                                        </>
                                      )}
                                    </div>
                                  </div>
                                </td>

                                {/* Experience */}
                                <td className="py-4 px-4 text-xs">
                                  <span className="font-bold text-slate-800">
                                    {cand?.yearsOfExperience || 0}
                                  </span>{' '}
                                  <span className="text-slate-400">năm KN</span>
                                </td>

                                {/* Matched & Missing Skills Summary */}
                                <td className="py-4 px-4" onClick={(e) => e.stopPropagation()}>
                                  <div className="space-y-1.5 max-w-xs">
                                    {/* Matched skills */}
                                    <div className="flex flex-wrap gap-1 items-center">
                                      {matchedList.length > 0 ? (
                                        matchedList.map((s, sIdx) => (
                                          <button
                                            key={sIdx}
                                            type="button"
                                            onClick={() => void handleOpenInsight(item, 'skills')}
                                            className="px-1.5 py-0.5 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 rounded text-[11px] font-medium transition cursor-pointer"
                                            title="Mở phần Đối chiếu Năng lực"
                                          >
                                            ✓ {s}
                                          </button>
                                        ))
                                      ) : (
                                        <span className="text-[11px] text-slate-400 italic">
                                          Không có
                                        </span>
                                      )}
                                      {!skillsExpanded && hasHiddenSkills && (
                                        <button
                                          type="button"
                                          onClick={() => toggleMatchSkillsExpand(item.id)}
                                          className="rounded bg-slate-200/80 hover:bg-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 transition cursor-pointer"
                                          title="Xem đầy đủ kỹ năng khớp/thiếu"
                                        >
                                          +
                                          {Math.max(0, (item.matchedSkills?.length || 0) - 3) +
                                            Math.max(0, (item.missingSkills?.length || 0) - 2)}
                                        </button>
                                      )}
                                      {skillsExpanded && hasHiddenSkills && (
                                        <button
                                          type="button"
                                          onClick={() => toggleMatchSkillsExpand(item.id)}
                                          className="rounded bg-slate-100 hover:bg-slate-200 px-1.5 py-0.5 text-[10px] font-semibold text-slate-600 transition cursor-pointer"
                                        >
                                          Thu gọn
                                        </button>
                                      )}
                                    </div>

                                    {/* Missing skills preview */}
                                    {missingList.length > 0 && (
                                      <div className="flex flex-wrap gap-1">
                                        {missingList.map((s, sIdx) => (
                                          <button
                                            key={sIdx}
                                            type="button"
                                            onClick={() => void handleOpenInsight(item, 'skills')}
                                            className="px-1.5 py-0.5 bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200 rounded text-[10px] transition cursor-pointer"
                                            title="Mở phần Đối chiếu Năng lực"
                                          >
                                            ✕ {s}
                                          </button>
                                        ))}
                                      </div>
                                    )}
                                  </div>
                                </td>

                                {/* Score & Badge */}
                                <td className="py-4 px-4 text-center" onClick={(e) => e.stopPropagation()}>
                                  <button
                                    type="button"
                                    onClick={() => void handleOpenInsight(item, 'score')}
                                    className="rounded-full transition hover:opacity-90 focus:outline-none focus:ring-2 focus:ring-blue-400 cursor-pointer"
                                    title="Xem chi tiết điểm số & 6 nhóm tiêu chí"
                                  >
                                    {renderScoreBadge(item.score)}
                                  </button>
                                </td>

                                {/* Actions */}
                                <td className="py-4 px-4 text-right">
                                  <div
                                    className="flex items-center justify-end gap-1.5"
                                    onClick={(e) => e.stopPropagation()}
                                  >
                                    <button
                                      onClick={() => void handleOpenInsight(item, 'overview')}
                                      className="inline-flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 hover:bg-blue-100 rounded-lg text-xs font-semibold transition"
                                      title="Xem tổng quan ứng viên"
                                    >
                                      <Eye className="w-3.5 h-3.5" />
                                      <span>Chi tiết</span>
                                    </button>

                                    {cand && (
                                      <button
                                        onClick={() => handleRequestDelete(cand)}
                                        className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                                        title="Xóa ứng viên cascade"
                                      >
                                        <Trash2 className="w-4 h-4" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}

        {/* ================= TAB 2: ALL CANDIDATES DIRECTORY (FR5.1) ================= */}
        {activeTab === 'allCandidates' && (
          <div className="glass-panel rounded-2xl border border-slate-200 overflow-hidden shadow-xs bg-white space-y-4 p-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100">
              <div>
                <h3 className="font-bold text-slate-800 text-base flex items-center gap-2">
                  <Users className="w-4 h-4 text-purple-600" />
                  <span>Danh mục toàn bộ ứng viên trong hệ thống</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tổng cộng {candidates.length} hồ sơ đã tải lên máy chủ và bóc tách dữ liệu
                </p>
              </div>

              {/* Search input */}
              <div className="relative min-w-[260px]">
                <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  placeholder="Tìm theo tên, email, kỹ năng..."
                  value={candidateSearchQuery}
                  onChange={(e) => {
                    setCandidateSearchQuery(e.target.value);
                    setAllCandidatesPage(1);
                  }}
                  className="w-full pl-9 pr-3 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs sm:text-sm focus:outline-hidden focus:ring-2 focus:ring-blue-500"
                />
              </div>
            </div>

            {filteredCandidates.length === 0 ? (
              <div className="p-12 text-center text-slate-400 text-sm">
                Không tìm thấy ứng viên nào phù hợp với từ khóa "{candidateSearchQuery}".
              </div>
            ) : (
              <>
                {isMobile ? (
                  <div className="divide-y divide-slate-100">
                    {paginatedCandidates.map((cand) => {
                      const isSkillsExpanded = expandedDirectorySkillIds.has(cand.id);
                      const visibleSkills = isSkillsExpanded ? cand.skills : (cand.skills || []).slice(0, 3);
                      return (
                        <div
                          key={cand.id}
                          onClick={() => handleOpenCandidateDetails(cand)}
                          className="space-y-2 py-3.5 transition active:bg-slate-50"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="truncate font-bold text-slate-900">{cand.fullName}</div>
                              <div className="text-xs text-slate-500">
                                {cand.yearsOfExperience} năm KN {cand.email ? `· ${cand.email}` : ''}
                              </div>
                            </div>
                            <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              <button
                                onClick={() => handleOpenCandidateDetails(cand)}
                                className="min-h-[36px] px-3 py-1 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold"
                              >
                                Xem
                              </button>
                              <button
                                disabled={!isOnline}
                                onClick={() => handleRequestDelete(cand)}
                                className="p-2 text-slate-400 hover:text-rose-600 rounded-lg disabled:opacity-40"
                                title="Xóa ứng viên"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </div>
                          {cand.skills?.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1" onClick={(e) => e.stopPropagation()}>
                              {visibleSkills.map((s, idx) => (
                                <span key={idx} className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs">
                                  {s}
                                </span>
                              ))}
                              {cand.skills.length > 3 && (
                                <button
                                  type="button"
                                  onClick={() => toggleDirectorySkillsExpand(cand.id)}
                                  className="rounded bg-slate-200/80 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700"
                                >
                                  {isSkillsExpanded ? 'Thu gọn' : `+${cand.skills.length - 3}`}
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-sm text-slate-600">
                  <thead className="bg-slate-50 text-[11px] uppercase tracking-wider text-slate-400 font-semibold border-b border-slate-100">
                    <tr>
                      <th className="py-3 px-4">Họ và tên</th>
                      <th className="py-3 px-4">Email & SĐT</th>
                      <th className="py-3 px-4">Kinh nghiệm</th>
                      <th className="py-3 px-4">Kỹ năng trích xuất</th>
                      <th className="py-3 px-4">Ngày tải lên</th>
                      <th className="py-3 px-4 text-right">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-normal">
                    {paginatedCandidates.map((cand) => {
                      const isSkillsExpanded = expandedDirectorySkillIds.has(cand.id);
                      const visibleSkills = isSkillsExpanded ? cand.skills : (cand.skills || []).slice(0, 4);
                      return (
                      <tr
                        key={cand.id}
                        className="hover:bg-slate-50/70 transition-colors cursor-pointer"
                        onClick={() => handleOpenCandidateDetails(cand)}
                      >
                        <td className="py-3.5 px-4 font-bold text-slate-900">
                          {cand.fullName}
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <div>{cand.email || 'N/A'}</div>
                          <div className="text-slate-400">{cand.phone || 'Chưa nhận diện'}</div>
                        </td>
                        <td className="py-3.5 px-4 text-xs">
                          <span className="font-semibold text-slate-800">
                            {cand.yearsOfExperience}
                          </span>{' '}
                          năm
                        </td>
                        <td className="py-3.5 px-4" onClick={(e) => e.stopPropagation()}>
                          <div className="flex flex-wrap gap-1 max-w-xs items-center">
                            {visibleSkills && visibleSkills.length > 0 ? (
                              visibleSkills.map((s, idx) => (
                                <span
                                  key={idx}
                                  className="px-2 py-0.5 bg-slate-100 text-slate-700 rounded text-xs"
                                >
                                  {s}
                                </span>
                              ))
                            ) : (
                              <span className="text-xs text-slate-400 italic">Chưa có</span>
                            )}
                            {cand.skills && cand.skills.length > 4 && (
                              <button
                                type="button"
                                onClick={() => toggleDirectorySkillsExpand(cand.id)}
                                className="rounded bg-slate-200/80 hover:bg-slate-300 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 transition cursor-pointer"
                              >
                                {isSkillsExpanded ? 'Thu gọn' : `+${cand.skills.length - 4}`}
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-xs text-slate-400">
                          {new Date(cand.createdAt).toLocaleDateString('vi-VN')}
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div
                            className="flex items-center justify-end gap-2"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <button
                              onClick={() => handleOpenCandidateDetails(cand)}
                              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-lg text-xs font-semibold transition"
                            >
                              Xem
                            </button>
                            <button
                              onClick={() => handleRequestDelete(cand)}
                              className="p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-50 rounded-lg transition"
                              title="Xóa ứng viên"
                            >
                              <Trash2 className="w-4 h-4" />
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
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3 text-xs text-slate-500">
                <div className="flex items-center gap-3">
                  <span>
                    Trang <strong className="text-slate-700">{Math.min(allCandidatesPage, allCandidatesTotalPages)}</strong> / {allCandidatesTotalPages} ({filteredCandidates.length} ứng viên)
                  </span>
                  <label className="inline-flex items-center gap-1.5">
                    <span>Hiển thị:</span>
                    <select
                      value={allCandidatesPageSize}
                      onChange={(e) => {
                        setAllCandidatesPageSize(Number(e.target.value));
                        setAllCandidatesPage(1);
                      }}
                      className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700"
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
                    disabled={allCandidatesPage <= 1}
                    onClick={() => setAllCandidatesPage((p) => Math.max(1, p - 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Trước
                  </button>
                  <button
                    type="button"
                    disabled={allCandidatesPage >= allCandidatesTotalPages}
                    onClick={() => setAllCandidatesPage((p) => Math.min(allCandidatesTotalPages, p + 1))}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                  >
                    Sau
                  </button>
                </div>
              </div>
              </>
            )}
          </div>
        )}
      </div>

      {/* AI Insight Drawer (FR5.3 & Wireframe 4.2.3) */}
      <CandidateInsightDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        candidate={selectedCandidateForDrawer}
        matchResult={selectedMatchForDrawer}
        jobTitle={currentJob?.title}
        plan={subscription?.name}
        initialSection={drawerSection}
        onDeleteRequest={(cand) => {
          setIsDrawerOpen(false);
          handleRequestDelete(cand);
        }}
      />

      {/* Delete Cascade Confirmation Modal (FR5.4 & UserFlow 4.1.3.e) */}
      <DeleteConfirmModal
        isOpen={isDeleteModalOpen}
        onClose={() => setIsDeleteModalOpen(false)}
        candidate={candidateToDelete}
        onConfirm={handleConfirmDelete}
        isDeleting={isDeleting}
      />
    </div>
  );
};
