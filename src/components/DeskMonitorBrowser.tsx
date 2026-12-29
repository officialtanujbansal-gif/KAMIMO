import { useEffect, useRef, useState } from "react";
import {
  CalendarDays,
  HardDrive,
  LogOut,
  Mail,
  Maximize2,
  Minimize2,
  Search,
  X,
} from "lucide-react";
import type { User } from "firebase/auth";
import {
  clearWorkspaceAccessToken,
  connectGoogleWorkspace,
  getCurrentGoogleProfile,
  subscribeWorkspaceAuth,
} from "@/lib/workspaceAuth";
import { GoogleSignInButton } from "@/components/monitor/GoogleSignInCard";
import { MonitorSearchTab } from "@/components/monitor/MonitorSearchTab";
import { MonitorDriveTab } from "@/components/monitor/MonitorDriveTab";
import { MonitorCalendarTab } from "@/components/monitor/MonitorCalendarTab";
import { MonitorGmailTab } from "@/components/monitor/MonitorGmailTab";
import { ActionTooltip } from "@/components/ui/icon-tooltip";
import { useDialogFocusTrap } from "@/hooks/useUnsavedChangesWarning";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

export type MonitorTabId = "search" | "drive" | "calendar" | "gmail";

const MONITOR_DESK_SRC = "/assets/aistudio/Gemini_Generated_Image__7__82e623e5.webp";
const ARTWORK_W = 2688;
const ARTWORK_H = 1512;
const ARTWORK_RATIO = ARTWORK_W / ARTWORK_H;

function useIsDesktopMonitor(): boolean {
  const [isDesktop, setIsDesktop] = useState<boolean>(() => {
    if (typeof window === "undefined") return true;
    return window.matchMedia("(min-width: 768px)").matches;
  });

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const update = () => setIsDesktop(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return isDesktop;
}

function useMonitorCoverRect(ref: React.RefObject<HTMLDivElement | null>, active: boolean) {
  const [rect, setRect] = useState<{
    left: number;
    top: number;
    width: number;
    height: number;
  } | null>(null);

  useEffect(() => {
    if (!active) return;
    const el = ref.current;
    if (!el) return;

    const compute = () => {
      const cw = el.clientWidth;
      const ch = el.clientHeight;
      if (cw <= 0 || ch <= 0) return;
      const containerRatio = cw / ch;
      let width = cw;
      let height = ch;
      let left = 0;
      let top = 0;
      if (containerRatio > ARTWORK_RATIO) {
        width = cw;
        height = cw / ARTWORK_RATIO;
        left = 0;
        top = (ch - height) * 0.44;
      } else {
        height = ch;
        width = ch * ARTWORK_RATIO;
        left = (cw - width) * 0.5;
        top = 0;
      }
      setRect({ left, top, width, height });
    };

    compute();
    const ro = new ResizeObserver(compute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, active]);

  return rect;
}

export function DeskMonitorBrowser({
  open,
  initialTab = "search",
  initialSearchSource = "web",
  onClose,
}: {
  open: boolean;
  initialTab?: MonitorTabId;
  initialSearchSource?: "web" | "youtube";
  onClose: () => void;
}) {
  const [tab, setTab] = useState<MonitorTabId>(initialTab);
  const [isFullView, setIsFullView] = useState(false);
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [googleUser, setGoogleUser] = useState<User | null>(null);
  const [isConnecting, setIsConnecting] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const stageRef = useRef<HTMLDivElement | null>(null);
  const dialogContainerRef = useRef<HTMLDivElement | null>(null);
  const isDesktop = useIsDesktopMonitor();
  const useFramedDesk = open && isDesktop && !isFullView;
  const coverRect = useMonitorCoverRect(stageRef, useFramedDesk);

  useEffect(() => {
    if (open) {
      setTab(initialTab);
    }
  }, [open, initialTab]);

  useEffect(() => {
    return subscribeWorkspaceAuth((token, user) => {
      setAccessToken(token);
      setGoogleUser(user);
    });
  }, []);

  useDialogFocusTrap(open, dialogContainerRef, { onEscape: onClose });

  const handleConnect = async () => {
    setIsConnecting(true);
    setAuthError(null);
    try {
      const result = await connectGoogleWorkspace();
      setAccessToken(result.accessToken);
      setGoogleUser(result.user);
      toast.success(`Connected as ${result.user.email || result.user.displayName}`);
    } catch (err) {
      const message =
        err instanceof Error
          ? err.message
          : "Sign-in was cancelled or blocked. Allow pop-ups and try again.";
      setAuthError(message);
    } finally {
      setIsConnecting(false);
    }
  };

  if (!open) return null;

  const profile = getCurrentGoogleProfile(googleUser);

  const tabs: Array<{ id: MonitorTabId; label: string; icon: typeof Search; accent: string }> = [
    { id: "search", label: "Search", icon: Search, accent: "text-cyan-300" },
    { id: "drive", label: "Drive", icon: HardDrive, accent: "text-emerald-300" },
    { id: "calendar", label: "Calendar", icon: CalendarDays, accent: "text-indigo-300" },
    { id: "gmail", label: "Gmail", icon: Mail, accent: "text-pink-300" },
  ];

  const renderMonitorScreen = (compact: boolean) => (
    <div
      onClick={(e) => e.stopPropagation()}
      className={cn(
        "flex h-full w-full flex-col bg-[linear-gradient(160deg,#0f1322_0%,#141026_100%)] overflow-hidden",
        compact
          ? "rounded-[6px]"
          : "rounded-[18px] border-[6px] border-[#1c202c] shadow-[0_32px_96px_rgba(0,0,0,0.95),0_0_0_1px_rgba(255,255,255,0.16)]",
      )}
    >
      {/* Top OS Chrome Bar + Tabs + User Google Profile */}
      <div
        className={cn(
          "flex flex-wrap items-center justify-between gap-1.5 border-b border-white/10 bg-[#0b0e18] shrink-0",
          compact ? "px-2 py-1" : "px-3 py-2",
        )}
      >
        <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
          <div className="flex items-center gap-1 mr-0.5">
            <ActionTooltip label="Close monitor (Esc)">
              <button
                type="button"
                onClick={onClose}
                aria-label="Close monitor"
                className={cn(
                  "rounded-full bg-[#ff5f56] hover:brightness-110 cursor-pointer",
                  compact ? "h-2.5 w-2.5" : "h-3 w-3",
                )}
              />
            </ActionTooltip>
            <span
              className={cn("rounded-full bg-[#ffbd2e]", compact ? "h-2.5 w-2.5" : "h-3 w-3")}
              aria-hidden="true"
            />
            <ActionTooltip label={isFullView ? "Exit full view" : "Toggle full view"}>
              <button
                type="button"
                onClick={() => setIsFullView((v) => !v)}
                aria-label="Toggle full view"
                className={cn(
                  "rounded-full bg-[#27c93f] hover:brightness-110 cursor-pointer",
                  compact ? "h-2.5 w-2.5" : "h-3 w-3",
                )}
              />
            </ActionTooltip>
          </div>

          {/* Embedded App Tabs */}
          <div className="flex items-center gap-0.5 flex-wrap">
            {tabs.map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setTab(item.id)}
                  className={cn(
                    "inline-flex items-center gap-1 rounded-md border font-semibold transition-all cursor-pointer",
                    compact ? "h-6 px-1.5 text-[10px]" : "h-8 px-2.5 text-xs",
                    active
                      ? "border-white/30 bg-white/14 text-white shadow-xs"
                      : "border-transparent bg-transparent text-slate-300 hover:bg-white/6 hover:text-white",
                  )}
                >
                  <Icon
                    className={cn(compact ? "h-3 w-3" : "h-3.5 w-3.5", active ? item.accent : "")}
                  />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Google Account Info + Full View + Close */}
        <div className="flex items-center gap-1 shrink-0">
          {profile && accessToken ? (
            <div className="flex items-center gap-1.5 rounded-full border border-white/15 bg-white/[0.06] pl-0.5 pr-1.5 py-0.5">
              {profile.photoURL ? (
                <img
                  src={profile.photoURL}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className={cn("rounded-full object-cover", compact ? "h-4.5 w-4.5" : "h-6 w-6")}
                />
              ) : (
                <span
                  className={cn(
                    "flex items-center justify-center rounded-full bg-cyan-500 font-bold text-white",
                    compact ? "h-4.5 w-4.5 text-[9px]" : "h-6 w-6 text-[10px]",
                  )}
                >
                  {profile.displayName.charAt(0).toUpperCase()}
                </span>
              )}
              {!compact && (
                <div className="hidden lg:flex flex-col leading-none max-w-[140px]">
                  <span className="truncate text-[10.5px] font-bold text-white">
                    {profile.displayName}
                  </span>
                  <span className="truncate text-[9px] text-slate-300">{profile.email}</span>
                </div>
              )}
              <ActionTooltip label="Disconnect Google Workspace access">
                <button
                  type="button"
                  onClick={() => {
                    clearWorkspaceAccessToken();
                    toast.info("Disconnected Google Workspace session");
                  }}
                  aria-label="Disconnect Google Workspace access"
                  className="text-slate-300 hover:text-rose-300 cursor-pointer p-0.5"
                >
                  <LogOut className="h-3 w-3" />
                </button>
              </ActionTooltip>
            </div>
          ) : (
            <GoogleSignInButton
              compact
              label={compact ? "Sign in" : profile ? "Reconnect Google" : "Sign in"}
              loading={isConnecting}
              onClick={() => void handleConnect()}
            />
          )}

          <ActionTooltip label={isFullView ? "Exit full view" : "Full view monitor"}>
            <button
              type="button"
              onClick={() => setIsFullView((v) => !v)}
              aria-label={isFullView ? "Exit full view" : "Full view monitor"}
              className={cn(
                "inline-flex items-center justify-center rounded-md border border-white/15 bg-white/6 text-white hover:bg-white/16 cursor-pointer",
                compact ? "h-6 w-6" : "h-8 w-8",
              )}
            >
              {isFullView ? (
                <Minimize2 className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
              ) : (
                <Maximize2 className={compact ? "h-3 w-3" : "h-3.5 w-3.5"} />
              )}
            </button>
          </ActionTooltip>

          <ActionTooltip label="Close monitor browser (Esc)">
            <button
              type="button"
              onClick={onClose}
              aria-label="Close monitor browser"
              className={cn(
                "inline-flex items-center justify-center rounded-md border border-white/15 bg-white/6 text-white hover:bg-rose-500/70 cursor-pointer",
                compact ? "h-6 w-6" : "h-8 w-8",
              )}
            >
              <X className={compact ? "h-3.5 w-3.5" : "h-4 w-4"} />
            </button>
          </ActionTooltip>
        </div>
      </div>

      {/* Active Embedded App Content */}
      <div className={cn("flex-1 min-h-0 overflow-hidden", compact ? "p-2" : "p-3 sm:p-4")}>
        {tab === "search" && <MonitorSearchTab initialSource={initialSearchSource} />}
        {tab === "drive" && (
          <MonitorDriveTab
            accessToken={accessToken}
            onConnect={() => void handleConnect()}
            isConnecting={isConnecting}
            authError={authError}
          />
        )}
        {tab === "calendar" && (
          <MonitorCalendarTab
            accessToken={accessToken}
            onConnect={() => void handleConnect()}
            isConnecting={isConnecting}
            authError={authError}
          />
        )}
        {tab === "gmail" && (
          <MonitorGmailTab
            accessToken={accessToken}
            onConnect={() => void handleConnect()}
            isConnecting={isConnecting}
            authError={authError}
          />
        )}
      </div>
    </div>
  );

  // Desktop Framed Rainy-Night iMac Monitor Desk View
  if (useFramedDesk) {
    return (
      <div
        ref={(el) => {
          stageRef.current = el;
          dialogContainerRef.current = el;
        }}
        role="dialog"
        aria-modal="true"
        aria-label="Kamimo Embedded Desk Monitor"
        onClick={onClose}
        className="fixed inset-0 z-50 overflow-hidden bg-[#130f1e] animate-lossless-reveal"
      >
        {/* Top floating exit bar */}
        <div className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between gap-3 bg-[linear-gradient(180deg,rgba(10,8,18,0.82)_0%,transparent_100%)] px-5 py-3">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onClose();
            }}
            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/20 bg-black/60 px-3 text-xs font-semibold text-white hover:bg-white/15 backdrop-blur-md cursor-pointer"
          >
            <X className="h-3.5 w-3.5" />
            <span>Back to Study Room</span>
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              setIsFullView(true);
            }}
            className="pointer-events-auto inline-flex h-8 items-center gap-1.5 rounded-lg border border-white/20 bg-black/60 px-3 text-xs font-semibold text-white hover:bg-white/15 backdrop-blur-md cursor-pointer"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            <span>Full Screen</span>
          </button>
        </div>

        <div
          style={
            coverRect
              ? {
                  left: `${coverRect.left}px`,
                  top: `${coverRect.top}px`,
                  width: `${coverRect.width}px`,
                  height: `${coverRect.height}px`,
                }
              : { inset: 0 }
          }
          className="absolute overflow-hidden"
        >
          <img
            src={MONITOR_DESK_SRC}
            alt="Kamimo rainy-night study desk monitor"
            referrerPolicy="no-referrer"
            draggable={false}
            className="absolute inset-0 h-full w-full object-fill select-none"
          />

          {/* Subtle rising coffee steam on the desk mug */}
          <svg
            aria-hidden="true"
            viewBox="0 0 2688 1512"
            className="pointer-events-none absolute inset-0 h-full w-full z-[5]"
          >
            <defs>
              <linearGradient id="browserDeskSteamGrad" x1="0" y1="1" x2="0" y2="0">
                <stop offset="0%" stopColor="#f8fafc" stopOpacity="0.48" />
                <stop offset="100%" stopColor="#cbd5e1" stopOpacity="0" />
              </linearGradient>
            </defs>
            <path
              d="M1534 1278 C1524 1236 1554 1196 1542 1152"
              fill="none"
              stroke="url(#browserDeskSteamGrad)"
              strokeWidth="5"
              strokeLinecap="round"
              className="desk-steam-wisp"
            />
            <path
              d="M1566 1272 C1580 1230 1550 1190 1568 1146"
              fill="none"
              stroke="url(#browserDeskSteamGrad)"
              strokeWidth="4"
              strokeLinecap="round"
              className="desk-steam-wisp desk-steam-wisp-delay"
            />
          </svg>

          {/* Soft bottom-right corner blend over watermark */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute right-0 bottom-0 h-[14%] w-[12%] z-[6] bg-[radial-gradient(ellipse_at_bottom_right,rgba(14,10,20,0.94)_0%,transparent_72%)]"
          />

          {/* Embedded live apps monitor screen positioned inside the silver iMac bezel */}
          <div
            aria-label="Desk monitor screen"
            style={{
              left: "19.55%",
              top: "16.55%",
              width: "51.95%",
              height: "51.8%",
            }}
            className="absolute z-10 overflow-hidden rounded-[6px] shadow-[inset_0_0_0_1px_rgba(0,0,0,0.6),0_12px_36px_rgba(0,0,0,0.55)]"
          >
            {renderMonitorScreen(true)}
          </div>
        </div>
      </div>
    );
  }

  // Full View / Mobile Modal
  return (
    <div
      ref={dialogContainerRef}
      role="dialog"
      aria-modal="true"
      aria-label="Kamimo Embedded Desk Monitor"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#05040b]/88 backdrop-blur-md p-1.5 sm:p-2.5 animate-lossless-reveal"
    >
      <div className="flex flex-col w-full h-[96vh] max-w-[1800px]">
        {renderMonitorScreen(false)}
      </div>
    </div>
  );
}
