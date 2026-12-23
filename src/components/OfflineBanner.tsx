import React from 'react';
import { WifiOff } from 'lucide-react';
import { useOnlineStatus } from '../hooks/useOnlineStatus';

export const OfflineBanner: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-[calc(5.75rem+env(safe-area-inset-bottom))] left-4 right-4 z-40 mx-auto flex max-w-sm items-center gap-2.5 rounded-xl border border-amber-300 bg-amber-50/95 px-4 py-2.5 text-xs font-medium text-amber-900 shadow-sm backdrop-blur-md md:bottom-5 md:left-5 md:right-auto"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" aria-hidden="true" />
      <span>Offline mode — changes are saved on this device.</span>
    </div>
  );
};
