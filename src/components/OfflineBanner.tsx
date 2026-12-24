import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-2.5 rounded-2xl border border-amber-200/85 bg-amber-50/76 px-4 py-2.5 text-xs font-medium text-amber-900 shadow-[0_12px_28px_rgba(28,25,23,0.12),inset_0_1px_0_rgba(255,255,255,0.85)] backdrop-blur-xl md:bottom-5 md:left-5 md:right-auto"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
      <span>Offline mode — changes are saved on this device.</span>
    </div>
  );
};
