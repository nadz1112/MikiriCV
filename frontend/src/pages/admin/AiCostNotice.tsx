import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { billingApi, type AiBillingInfo } from '../../services/subscriptionApi';

export function AiCostNotice({ unknownCalls = 0, missingTokens = 0 }: { unknownCalls?: number; missingTokens?: number }) {
  const [info, setInfo] = useState<AiBillingInfo>();
  useEffect(() => {
    let cancelled = false;
    void billingApi.info().then((value) => { if (!cancelled) setInfo(value); }).catch(() => { /* Usage remains visible if configuration metadata is unavailable. */ });
    return () => { cancelled = true; };
  }, []);
  return <div className="mt-3 space-y-2 text-sm">
    {info?.status === 'MISSING' && <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-amber-900">Chưa có đơn giá cho model {info.model}. <Link to="/admin/plans?tab=prices" className="font-semibold underline">Cấu hình đơn giá AI</Link> để áp dụng cho lần gọi mới.</p>}
    {unknownCalls > 0 && <p className="rounded-lg bg-slate-100 p-3 text-slate-700">{missingTokens > 0 ? 'Có lượt gọi chưa có dữ liệu token, chi phí đang chờ đối soát.' : 'Một số lượt gọi chưa ghi nhận đủ chi phí. Kiểm tra lịch sử và phiên bản đơn giá tại thời điểm gọi.'} <Link to="/admin/plans?tab=companies" className="font-semibold text-blue-700 underline">Xem lịch sử tài khoản</Link></p>}
    <p className="text-xs text-slate-500">Phí API tính theo token và đơn giá đã lưu khi gọi; độc lập với gói FREE/PLUS.</p>
  </div>;
}
