import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { check, type Update } from "@tauri-apps/plugin-updater";
import { relaunch } from "@tauri-apps/plugin-process";
import { CookieIcon, DownloadIcon, PackageIcon } from "lucide-react";
import { NoticeCard } from "@/components/downly/notice-card";
import { formatBytes } from "@/lib/downly";
import { updateDownloadPercent } from "@/lib/update-progress";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { TitleBar } from "@/components/title-bar";
import { HistoryPage } from "@/pages/history-page";
import { QueuePage } from "@/pages/queue-page";
import { SettingsPage } from "@/pages/settings-page";
import { useDownly } from "@/hooks/use-downly";
import { archiveSessionAll } from "@/lib/api";
import { useTools } from "@/hooks/use-tools";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Progress } from "@/components/ui/progress";
import { Spinner } from "@/components/ui/spinner";
import { toast, Toaster } from "@/components/ui/toast";
import { toastError } from "@/lib/errors";

const staleCookiesReminderKey = "downly-hide-stale-cookies-reminder";

type PageId = "queue" | "history" | "settings";

export default function App() {
	const { t, i18n } = useTranslation();
	const { snapshot, ready } = useDownly();
	const tools = useTools();
	const [settingsTarget, setSettingsTarget] = useState<"cookies-browser-control" | "third-party-tools-heading" | null>(null);
	const [page, setPage] = useState<PageId>("queue");
	const [appOffer, setAppOffer] = useState<Update | null>(null);
	const lastAppOfferVersion = useRef<string | undefined>(undefined);
	const [appCheckRequest, setAppCheckRequest] = useState(0);
	const [appNoticeOpen, setAppNoticeOpen] = useState(false);
	const [appChecking, setAppChecking] = useState(true);
	const [appCheckFailed, setAppCheckFailed] = useState(false);
	const [activeUpdate, setActiveUpdate] = useState<"app" | "tools" | null>(null);
	const updateLock = useRef(false);
	const [appTransfer, setAppTransfer] = useState({ received: 0, total: null as number | null, installing: false });
	const [askClose, setAskClose] = useState(false);
	const [staleCookiesDismissed, setStaleCookiesDismissed] = useState(() => localStorage.getItem(staleCookiesReminderKey) === "true");
	const pageContentRef = useRef<HTMLDivElement>(null);

	const downloading = snapshot.queue.some((item) => item.status === "active") || snapshot.progress != null;
	useEffect(() => {
		const content = pageContentRef.current;
		if (!content || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		const animation = content.animate(
			[{ opacity: 0.82, transform: "translateY(4px)" }, { opacity: 1, transform: "translateY(0)" }],
			{ duration: 180, easing: "ease-out" },
		);
		return () => animation.cancel();
	}, [page]);
	function navigateTo(nextPage: PageId) {
		if (nextPage === "settings" && page !== "settings") {
			setAppCheckRequest((request) => request + 1);
		}
		setPage(nextPage);
	}
	const requestClose = () => {
		if (!tools.ready || updateLock.current) return;
		if (downloading) {
			setAskClose(true);
			return;
		}
		void getCurrentWindow().close();
	};

	useEffect(() => {
		if (!tools.ready) return;
		let cancelled = false;
		setAppChecking(true);
		setAppCheckFailed(false);
		void check().then((update) => {
			if (cancelled) {
				void update?.close().catch(() => undefined);
				return;
			}
			setAppOffer(update);
			if (lastAppOfferVersion.current !== update?.version) {
				setAppNoticeOpen(update != null);
				lastAppOfferVersion.current = update?.version;
			}
		}).catch(() => {
			if (!cancelled) setAppCheckFailed(true);
		}).finally(() => {
			if (!cancelled) setAppChecking(false);
		});
		return () => { cancelled = true; };
	}, [tools.ready, appCheckRequest]);
	useEffect(() => () => { void appOffer?.close().catch(() => undefined); }, [appOffer]);

	async function installUpdate(kind: "app" | "tools") {
		if (updateLock.current || downloading || !tools.ready) return;
		if (kind === "app" ? !appOffer || appChecking : !tools.status?.update_available) return;

		updateLock.current = true;
		setActiveUpdate(kind);
		try {
			if (kind === "tools") {
				const result = await tools.updateAll();
				toast.add(result.check_incomplete
					? { title: t("tools.checkFailed"), type: "warning" }
					: { title: t("tools.updated"), type: "success" });
			} else if (appOffer) {
				setAppTransfer({ received: 0, total: null, installing: false });
				await appOffer.downloadAndInstall((event) => {
					if (event.event === "Started") {
						setAppTransfer({ received: 0, total: event.data.contentLength ?? null, installing: false });
					} else if (event.event === "Progress") {
						setAppTransfer((transfer) => ({ ...transfer, received: transfer.received + event.data.chunkLength }));
					} else {
						setAppTransfer((transfer) => ({ ...transfer, installing: true }));
					}
				});
				await relaunch();
			}
		} catch (error) {
			toastError(error, t("settings.updateFailed"));
		} finally {
			updateLock.current = false;
			setActiveUpdate(null);
		}
	}

	useEffect(() => {
		const window = getCurrentWindow();
		let unlisten: (() => void) | undefined;
		let cancelled = false;
		void window
			.onCloseRequested((event) => {
				if (!tools.ready || updateLock.current) {
					event.preventDefault();
					return;
				}
				if (downloading) {
					event.preventDefault();
					setAskClose(true);
				}
			})
			.then((fn) => {
				if (cancelled) fn();
				else unlisten = fn;
			});
		return () => {
			cancelled = true;
			unlisten?.();
		};
	}, [downloading, tools.ready]);

	const toolProgress = tools.progress;
	const transfer = activeUpdate === "app"
		? appTransfer.installing ? null : appTransfer
		: toolProgress?.phase === "downloading" ? toolProgress : null;
	const percent = transfer ? updateDownloadPercent(transfer.received, transfer.total) : null;
	const progressLabel = activeUpdate === "app"
		? t(appTransfer.installing ? "settings.updateInstalling" : "settings.updateDownloading")
		: toolProgress?.tool
			? t(`tools.${toolProgress.phase}`, { tool: t(`tools.names.${toolProgress.tool}`, toolProgress.tool) })
			: t("tools.checking");

	const updatedAt = snapshot.settings.cookies_updated_at;
	const staleCookiesOpen = ready && !staleCookiesDismissed && snapshot.settings.cookies_browser === "manual"
		&& updatedAt != null && Date.now() / 1000 - updatedAt >= 7 * 24 * 60 * 60;

	return (
		<Toaster>
			<div className="flex h-svh flex-col bg-background">
				<TitleBar
					page={page}
					onNavigate={navigateTo}
					onClose={requestClose}
				/>
				<Dialog open={!tools.ready && (tools.progress != null || tools.installError != null)} onOpenChange={() => {}}>
					<DialogContent showCloseButton={false}>
						<DialogHeader>
							<DialogTitle>{t("tools.installTitle")}</DialogTitle>
							<DialogDescription>{t("tools.installBody")}</DialogDescription>
						</DialogHeader>
						<div className="flex flex-col gap-3">
							<p className="text-sm font-medium">
								{tools.installError ? t("tools.installFailed") : tools.progress?.tool ? t(`tools.${tools.progress.phase}`, { tool: t(`tools.names.${tools.progress.tool}`, tools.progress.tool) }) : t("tools.checking")}
							</p>
							{!tools.installError ? <Progress value={tools.progress?.total ? Math.min(100, Math.round((tools.progress.received / tools.progress.total) * 100)) : null} /> : null}
							{tools.installError ? <p role="alert" className="break-words text-sm text-destructive">{tools.installError}</p> : null}
						</div>
						{tools.installError ? <DialogFooter>
							<Button type="button" variant="outline" onClick={() => void getCurrentWindow().destroy()}>{t("tools.quit")}</Button>
							<Button type="button" onClick={tools.retryInstall}>{t("tools.retry")}</Button>
						</DialogFooter> : null}
					</DialogContent>
				</Dialog>
				<main className="min-h-0 flex-1 overflow-hidden">
					<ScrollArea className="h-full min-h-0">
						<div ref={pageContentRef} className="flex flex-col gap-4 px-6 py-6 sm:px-8 sm:py-7">
							<div className={page === "queue" ? "contents" : "hidden"}>
								<QueuePage snapshot={snapshot} />
							</div>
							{page === "history" ? <HistoryPage snapshot={snapshot} /> : null}
							{page === "settings" ? <SettingsPage snapshot={snapshot} tools={tools} appUpdate={{ offer: appOffer, checking: appChecking, failed: appCheckFailed }} onUpdate={installUpdate} focusTarget={settingsTarget} onTargetFocused={() => setSettingsTarget(null)} /> : null}
						</div>
					</ScrollArea>
				</main>
				<AlertDialog open={askClose} onOpenChange={setAskClose}>
					<AlertDialogContent>
						<AlertDialogHeader>
							<AlertDialogTitle>{t("close.title")}</AlertDialogTitle>
							<AlertDialogDescription>{t("close.body")}</AlertDialogDescription>
						</AlertDialogHeader>
						<AlertDialogFooter>
							<AlertDialogCancel>{t("close.stay")}</AlertDialogCancel>
							<AlertDialogAction
								onClick={() => {
									void archiveSessionAll()
										.catch((err) => {
											toastError(err, t("close.archiveFailed"));
										})
										.finally(() => {
											void getCurrentWindow().destroy();
										});
								}}>
								{t("close.quit")}
							</AlertDialogAction>
						</AlertDialogFooter>
					</AlertDialogContent>
				</AlertDialog>
				<section aria-label={t("notices.label")} aria-live="polite" className="pointer-events-none fixed right-4 bottom-4 z-40 flex w-[calc(100%-2rem)] max-w-sm flex-col gap-2">
					{!activeUpdate && staleCookiesOpen ? (
						<NoticeCard icon={CookieIcon} title={t("notices.cookiesTitle")} description={t("notices.cookiesBody")} onClose={() => setStaleCookiesDismissed(true)}>
							<div className="flex flex-wrap justify-end gap-2">
								<Button type="button" variant="ghost" size="sm" onClick={() => {
									localStorage.setItem(staleCookiesReminderKey, "true");
									setStaleCookiesDismissed(true);
								}}>{t("settings.cookiesNeverRemind")}</Button>
								<Button type="button" variant="outline" size="sm" onClick={() => {
									setStaleCookiesDismissed(true);
									setSettingsTarget("cookies-browser-control");
									navigateTo("settings");
								}}>{t("settings.cookiesOpenSettings")}</Button>
							</div>
						</NoticeCard>
					) : null}
					{!activeUpdate && tools.updateNoticeOpen && tools.status?.update_available ? (
						<NoticeCard icon={PackageIcon} title={t("notices.toolsTitle")} description={t("notices.toolsBody")} onClose={tools.dismissUpdateNotice}>
							<div className="flex flex-wrap justify-end gap-2">
								<Button type="button" variant="outline" size="sm" onClick={() => {
									tools.dismissUpdateNotice();
									setSettingsTarget("third-party-tools-heading");
									navigateTo("settings");
								}}>{t("notices.toolsDetails")}</Button>
								<Button type="button" size="sm" disabled={downloading} onClick={() => void installUpdate("tools")}>
									{t(downloading ? "settings.updateWaitForDownloads" : "settings.updateAction")}
								</Button>
							</div>
						</NoticeCard>
					) : null}
					{!activeUpdate && appNoticeOpen && appOffer ? (
						<NoticeCard icon={DownloadIcon} title={t("notices.appTitle", { version: appOffer.version.replace(/^v/i, "") })} description={t("notices.appBody")} onClose={() => setAppNoticeOpen(false)}>
							<Button type="button" size="sm" className="self-end" disabled={downloading || appChecking} onClick={() => void installUpdate("app")}>
								{t(downloading ? "settings.updateWaitForDownloads" : "settings.updateApp")}
							</Button>
						</NoticeCard>
					) : null}
				</section>
				<Dialog open={activeUpdate != null} onOpenChange={() => {}}>
					<DialogContent showCloseButton={false}>
						<DialogHeader>
							<DialogTitle>{t(activeUpdate === "app" ? "notices.appUpdating" : "tools.updating")}</DialogTitle>
							<DialogDescription aria-live="polite">{progressLabel}</DialogDescription>
						</DialogHeader>
						{percent != null ? <Progress value={percent} aria-label={progressLabel} /> : <Spinner aria-hidden="true" />}
						{transfer ? (
							<p className="text-xs tabular-nums text-muted-foreground">
								{percent != null
									? t("notices.transferProgress", {
										received: formatBytes(transfer.received) || "0 B",
										total: formatBytes(transfer.total),
										percent: new Intl.NumberFormat(i18n.resolvedLanguage, { style: "percent" }).format(percent / 100),
									})
									: formatBytes(transfer.received) || "0 B"}
							</p>
						) : null}
					</DialogContent>
				</Dialog>
			</div>
		</Toaster>
	);
}
