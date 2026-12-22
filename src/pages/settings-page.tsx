import { ToolVersions } from "@/components/downly/tool-versions";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Update } from "@tauri-apps/plugin-updater";
import { openUrl } from "@tauri-apps/plugin-opener";
import { open } from "@tauri-apps/plugin-dialog";
import { FileIcon, GlobeIcon, PaletteIcon, CookieIcon, DownloadIcon, GaugeIcon, MonitorIcon, SunIcon, MoonIcon, CheckIcon, CircleAlertIcon, ImageIcon, Trash2Icon } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Field, FieldTitle } from "@/components/ui/field";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { DownloadFolderField } from "@/components/downly/download-folder-field";
import { PageShell } from "@/components/downly/page-shell";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { Spinner } from "@/components/ui/spinner";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { chooseLanguage, type Language } from "@/i18n";
import { useTheme, type ThemeChoice } from "@/theme";
import { appVersion, clearThumbnailCache, getThumbnailCacheSize, importCookiesFile, setCookiesBrowser, setDownloadSpeedLimit, setTempDownloads, setThumbnailCache } from "@/lib/api";
import { toastError } from "@/lib/errors";
import { formatBytes, type CookiesBrowser, type Snapshot } from "@/lib/downly";
import type { ToolsController } from "@/hooks/use-tools";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";

const languages: Language[] = ["en", "tr"];
const themes: ThemeChoice[] = ["system", "light", "dark"];
const themeIcons = { system: MonitorIcon, light: SunIcon, dark: MoonIcon, CheckIcon, CircleAlertIcon };

type Props = {
	snapshot: Snapshot;
	tools: ToolsController;
	appUpdate: { offer: Update | null; checking: boolean; failed: boolean };
	onUpdate: (kind: "app" | "tools") => Promise<void>;
	focusTarget: "cookies-browser-control" | "third-party-tools-heading" | null;
	onTargetFocused: () => void;
};

export function SettingsPage({ snapshot, tools, appUpdate, onUpdate, focusTarget, onTargetFocused }: Props) {
	const { t, i18n } = useTranslation();
	const { theme, chooseTheme } = useTheme();
	const language: Language = i18n.resolvedLanguage === "tr" ? "tr" : "en";
	const [version, setVersion] = useState("");
	const [cookiesBusy, setCookiesBusy] = useState(false);
	const [cookieDialogOpen, setCookieDialogOpen] = useState(false);
	const [clearThumbnailsOpen, setClearThumbnailsOpen] = useState(false);
	const [thumbnailCacheSize, setThumbnailCacheSize] = useState<number | null>(null);
	const [thumbnailCacheBusy, setThumbnailCacheBusy] = useState(false);
	const [speedUnit, setSpeedUnit] = useState<"mbps" | "mbit">("mbps");
	const [speedInput, setSpeedInput] = useState("");
	const [speedError, setSpeedError] = useState(false);
	const speedLimitBytesPerSecond = snapshot.settings.download_speed_limit_bytes_per_second;
	const [speedLimitEnabled, setSpeedLimitEnabled] = useState(speedLimitBytesPerSecond != null);
	useEffect(() => {
		setSpeedLimitEnabled(speedLimitBytesPerSecond != null);
		if (speedLimitBytesPerSecond == null) setSpeedInput("");
		else setSpeedInput(String(Number((speedLimitBytesPerSecond / (speedUnit === "mbps" ? 1_000_000 : 125_000)).toFixed(3))));
	}, [speedLimitBytesPerSecond]);

	useEffect(() => {
		let cancelled = false;
		void getThumbnailCacheSize().then((size) => {
			if (!cancelled) setThumbnailCacheSize(size);
		}).catch((err) => toastError(err, t("settings.storageFailed")));
		return () => { cancelled = true; };
	}, [t]);

	async function confirmClearThumbnails() {
		setThumbnailCacheBusy(true);
		try {
			await clearThumbnailCache();
			setThumbnailCacheSize(0);
			setClearThumbnailsOpen(false);
		} catch (err) {
			toastError(err, t("settings.storageFailed"));
		} finally {
			setThumbnailCacheBusy(false);
		}
	}

	function changeSpeedUnit(unit: "mbps" | "mbit") {
		if (unit === speedUnit) return;
		const parsed = Number(speedInput.replace(",", "."));
		if (Number.isFinite(parsed) && parsed > 0) {
			const bytesPerSecond = parsed * (speedUnit === "mbps" ? 1_000_000 : 125_000);
			setSpeedInput(String(Number((bytesPerSecond / (unit === "mbps" ? 1_000_000 : 125_000)).toFixed(3))));
		}
		setSpeedUnit(unit);
	}

	async function saveSpeedLimit() {
		const parsed = Number(speedInput.trim().replace(",", "."));
		if (!speedInput.trim() || !Number.isFinite(parsed) || parsed <= 0) {
			setSpeedError(true);
			return;
		}
		const bytesPerSecond = Math.round(parsed * (speedUnit === "mbps" ? 1_000_000 : 125_000));
		if (!Number.isSafeInteger(bytesPerSecond) || bytesPerSecond < 1) {
			setSpeedError(true);
			return;
		}
		setSpeedError(false);
		try { await setDownloadSpeedLimit(bytesPerSecond); }
		catch (err) { toastError(err, t("settings.speedLimitFailed")); }
	}

	useEffect(() => {
		let cancelled = false;
		void appVersion().then((value) => {
			if (!cancelled) setVersion(value);
		}).catch(() => undefined);
		return () => { cancelled = true; };
	}, []);

	useEffect(() => {
		if (!focusTarget) return;
		document.getElementById(focusTarget)?.focus();
		onTargetFocused();
	}, [focusTarget, onTargetFocused]);

	const appNewer = Boolean(appUpdate.offer);
	const downloadRunning = snapshot.queue.some((item) => item.status === "active") || snapshot.progress != null;

	const cookiesBrowsers = ["disabled", "firefox", "manual"] as const;
	const cookiesBrowserItems = cookiesBrowsers.map((browser) => ({
		value: browser,
		label: t(`settings.cookiesBrowsers.${browser}`),
	}));

	async function chooseCookiesFile() {
		const picked = await open({
			multiple: false,
			filters: [{ name: "Netscape cookies.txt", extensions: ["txt"] }],
			title: t("settings.cookiesManualTitle"),
		});
		if (typeof picked !== "string") {
			return;
		}
		setCookiesBusy(true);
		try {
			await importCookiesFile(picked);
			setCookieDialogOpen(false);
		} catch (err) {
			toastError(err, t("settings.cookiesBrowserFailed"));
		} finally {
			setCookiesBusy(false);
		}
	}

	return (
		<PageShell>
			<header className="flex flex-col gap-1 pb-1">
				<h1 className="text-2xl font-semibold tracking-tight text-foreground">{t("settings.title")}</h1>
				<p className="text-sm text-muted-foreground">{t("settings.sub")}</p>
			</header>
			<section aria-labelledby="preferences-heading">
				<h2 id="preferences-heading" className="mb-2 text-xs font-medium text-muted-foreground">{t("settings.preferences")}</h2>
				<div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card px-4">
					<Field orientation="horizontal" className="flex-col items-start justify-between gap-3 py-3 sm:flex-row sm:items-center">
						<FieldTitle id="language-label"><GlobeIcon className="size-4 text-muted-foreground" />{t("settings.language")}</FieldTitle>
						<ToggleGroup className="rounded-lg bg-muted/60 p-1" aria-labelledby="language-label" size="sm" spacing={1} value={[language]} onValueChange={(value) => {
							const next = value[0];
							if (next === "en" || next === "tr") chooseLanguage(next);
						}}>
							{languages.map((item) => <ToggleGroupItem key={item} value={item} className="aria-pressed:bg-background aria-pressed:shadow-xs">{t(`settings.languages.${item}`)}</ToggleGroupItem>)}
						</ToggleGroup>
					</Field>
					<Field orientation="horizontal" className="flex-col items-start justify-between gap-3 py-3 sm:flex-row sm:items-center">
						<FieldTitle id="theme-label"><PaletteIcon className="size-4 text-muted-foreground" />{t("settings.theme")}</FieldTitle>
						<ToggleGroup className="rounded-lg bg-muted/60 p-1" aria-labelledby="theme-label" size="sm" spacing={1} value={[theme]} onValueChange={(value) => {
							const next = value[0];
							if (next === "system" || next === "light" || next === "dark") chooseTheme(next);
						}}>
							{themes.map((item) => {
								const Icon = themeIcons[item];
								return <ToggleGroupItem key={item} value={item} className="gap-1.5 aria-pressed:bg-background aria-pressed:shadow-xs"><Icon className="size-3.5" aria-hidden="true" />{t(`settings.themes.${item}`)}</ToggleGroupItem>;
							})}
						</ToggleGroup>
					</Field>
				</div>
			</section>
			<section aria-labelledby="downloads-heading">
				<h2 id="downloads-heading" className="mb-2 text-xs font-medium text-muted-foreground">{t("settings.downloads")}</h2>
				<div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card px-4">
					<DownloadFolderField path={snapshot.settings.download_dir} />
					<Field className="py-3">
						<div className="flex items-start justify-between gap-4">
							<div className="min-w-0 space-y-1">
								<FieldTitle id="temp-downloads-label"><DownloadIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{t("settings.tempDownloads")}</FieldTitle>
								<p className="pl-6 text-xs leading-4 text-muted-foreground">{t("settings.tempDownloadsDescription")}</p>
							</div>
							<Checkbox className="size-5 shrink-0 after:inset-0" id="temp-downloads-enabled" aria-labelledby="temp-downloads-label" checked={snapshot.settings.use_temp_downloads} onCheckedChange={(checked) => {
								void setTempDownloads(checked === true).catch((err) => toastError(err, t("settings.tempDownloadsFailed")));
							}} />
						</div>
					</Field>
					<Field className="py-3">
						<div className="flex items-start justify-between gap-4">
							<div className="min-w-0 space-y-1">
								<FieldTitle id="speed-limit-label"><GaugeIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{t("settings.speedLimit")}</FieldTitle>
								<p className="pl-6 text-xs leading-4 text-muted-foreground">{t("settings.speedLimitDescription")}</p>
							</div>
							<Checkbox className="size-5 shrink-0 after:inset-0" id="speed-limit-enabled" aria-labelledby="speed-limit-label" checked={speedLimitEnabled} onCheckedChange={(checked) => {
								setSpeedLimitEnabled(checked === true);
								if (checked === true) { setSpeedInput(""); setSpeedError(false); }
								else {
									setSpeedError(false);
									void setDownloadSpeedLimit(null).catch((err) => {
										setSpeedLimitEnabled(speedLimitBytesPerSecond != null);
										toastError(err, t("settings.speedLimitFailed"));
									});
								}
							}} />
						</div>
						{speedLimitEnabled ? <div className="flex w-full max-w-sm items-start gap-2 pl-6">
							<div className="flex-1">
								<Input className="!h-9" aria-label={t("settings.speedLimitValue")} placeholder={t(speedUnit === "mbps" ? "settings.speedLimitPlaceholderMb" : "settings.speedLimitPlaceholderMbps")} inputMode="decimal" value={speedInput} aria-invalid={speedError} onChange={(event) => { setSpeedInput(event.target.value); setSpeedError(false); }} onBlur={() => { if (speedInput.trim()) void saveSpeedLimit(); }} onKeyDown={(event) => { if (event.key === "Enter") { event.preventDefault(); void saveSpeedLimit(); } }} />
								{speedError ? <p className="mt-1 text-xs text-destructive">{t("settings.speedLimitInvalid")}</p> : null}
							</div>
							<Select items={[{ value: "mbps", label: "MB/s" }, { value: "mbit", label: "Mbps" }]} value={speedUnit} onValueChange={(value) => { if (value === "mbps" || value === "mbit") changeSpeedUnit(value); }}>
								<SelectTrigger aria-label={t("settings.speedLimitUnit")} className="!h-9 w-28"><SelectValue /></SelectTrigger>
								<SelectContent><SelectGroup><SelectItem value="mbps">MB/s</SelectItem><SelectItem value="mbit">Mbps</SelectItem></SelectGroup></SelectContent>
							</Select>
						</div> : null}
					</Field>
					<Field orientation="horizontal" className="flex-col items-start justify-between gap-3 py-3 sm:flex-row sm:items-center">
						<div className="min-w-0 flex-1 space-y-1">
							<FieldTitle id="cookies-browser-label"><CookieIcon className="size-4 text-muted-foreground" />{t("settings.cookiesBrowser")}</FieldTitle>
							<p className="pl-6 text-xs leading-4 text-muted-foreground">{t("settings.cookiesBrowserDescription")}</p>
						</div>
						<div className="w-full min-w-0 sm:w-80 sm:flex-none">
							<Select items={cookiesBrowserItems} value={snapshot.settings.cookies_browser} disabled={cookiesBusy} onValueChange={(value) => {
							if (value === "manual") setCookieDialogOpen(true);
							else if (value === "disabled" || value === "firefox") {
								setCookiesBusy(true);
								void setCookiesBrowser(value as CookiesBrowser).catch((err) => toastError(err, t("settings.cookiesBrowserFailed"))).finally(() => setCookiesBusy(false));
							}
							}}>
								<SelectTrigger id="cookies-browser-control" aria-labelledby="cookies-browser-label" className="!h-9 !w-full">
									{cookiesBusy ? <Spinner data-icon="inline-start" /> : null}
									<SelectValue />
								</SelectTrigger>
								<SelectContent>
									<SelectGroup>{cookiesBrowsers.map((browser) => <SelectItem key={browser} value={browser}>{t(`settings.cookiesBrowsers.${browser}`)}</SelectItem>)}</SelectGroup>
								</SelectContent>
							</Select>
							{snapshot.settings.cookies_browser === "manual" ? <p className="text-xs text-muted-foreground">
								{t("settings.cookiesUpdated", { date: snapshot.settings.cookies_updated_at ? new Date(snapshot.settings.cookies_updated_at * 1000).toLocaleDateString() : "" })}
								<Button type="button" variant="link" size="sm" className="h-auto px-1" disabled={cookiesBusy} onClick={() => setCookieDialogOpen(true)}>{t("settings.cookiesReplace")}</Button>
							</p> : null}
						</div>
					</Field>
				</div>
			</section>
			<section aria-labelledby="storage-heading">
				<h2 id="storage-heading" className="mb-2 text-xs font-medium text-muted-foreground">{t("settings.storage")}</h2>
				<div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card px-4">
					<Field className="py-3">
						<div className="flex items-start justify-between gap-4">
							<div className="min-w-0 space-y-1">
								<FieldTitle id="thumbnail-cache-label"><ImageIcon className="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />{t("settings.cacheThumbnails")}</FieldTitle>
								<p className="pl-6 text-xs leading-4 text-muted-foreground">{t("settings.cacheThumbnailsDescription")}</p>
							</div>
							<Checkbox className="size-5 shrink-0 after:inset-0" id="thumbnail-cache-enabled" aria-labelledby="thumbnail-cache-label" checked={snapshot.settings.cache_thumbnails} onCheckedChange={(checked) => {
								void setThumbnailCache(checked === true).catch((err) => toastError(err, t("settings.storageFailed")));
							}} />
						</div>
					</Field>
					<Field orientation="horizontal" className="flex-col items-start justify-between gap-3 py-3 sm:flex-row sm:items-center">
						<FieldTitle id="clear-thumbnails-label"><Trash2Icon className="size-4 text-muted-foreground" aria-hidden="true" />{t("settings.thumbnailCache")}</FieldTitle>
						<div className="flex w-full items-center justify-between gap-3 sm:w-auto">
							<span className="text-xs tabular-nums text-muted-foreground" aria-live="polite">{thumbnailCacheSize == null ? "—" : formatBytes(thumbnailCacheSize)}</span>
							<Button type="button" variant="outline" size="sm" disabled={thumbnailCacheBusy || thumbnailCacheSize === 0} onClick={() => setClearThumbnailsOpen(true)}>
								<Trash2Icon data-icon="inline-start" />{t("settings.clearThumbnails")}
							</Button>
						</div>
					</Field>
				</div>
			</section>
			<section aria-labelledby="updates-heading">
				<h2 id="updates-heading" className="mb-2 text-xs font-medium text-muted-foreground">{t("settings.updateTitle")}</h2>
				<div className="divide-y divide-border/60 rounded-xl border border-border/70 bg-card px-4">
					<div className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
						<div className="min-w-0">
							<div className="flex flex-wrap items-center gap-2">
								<DownloadIcon className="size-4 text-muted-foreground" aria-hidden="true" />
								<h3 className="text-sm font-medium">{t("settings.appVersion")}</h3>
								<Badge variant="outline">{version || "—"}</Badge>
							</div>
							<div role="status" className="mt-2 pl-6">
								<Badge variant={appUpdate.checking ? "secondary" : appUpdate.failed ? "destructive" : appNewer ? "secondary" : "success"}>
									{appUpdate.checking ? <Spinner /> : appUpdate.failed ? <CircleAlertIcon /> : appNewer ? <DownloadIcon /> : <CheckIcon />}
									{appUpdate.checking ? t("settings.updateChecking") : appUpdate.failed ? t("settings.updateCheckFailed") : appNewer ? t("settings.updateFound", { version: appUpdate.offer?.version }) : t("settings.updateNone")}
								</Badge>
							</div>
						</div>
						{appNewer ? <Button type="button" size="sm" className="sm:justify-self-end" disabled={downloadRunning || appUpdate.checking} onClick={() => void onUpdate("app")}>
							{t(downloadRunning ? "settings.updateWaitForDownloads" : "settings.updateAction")}
						</Button> : null}
					</div>
					<div className="grid gap-3 py-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
						<div className="min-w-0">
							<div className="flex flex-wrap items-center gap-2">
								<FileIcon className="size-4 text-muted-foreground" aria-hidden="true" />
								<h3 id="third-party-tools-heading" tabIndex={-1} className="text-sm font-medium">{t("settings.thirdPartyTools")}</h3>
							</div>
							<div role="status" className="mt-2 pl-6">
								<Badge variant={!tools.ready || tools.checking ? "secondary" : tools.checkFailed ? "destructive" : tools.status?.update_available ? "secondary" : "success"}>
									{!tools.ready || tools.checking ? <Spinner /> : tools.checkFailed ? <CircleAlertIcon /> : tools.status?.update_available ? <DownloadIcon /> : <CheckIcon />}
									{!tools.ready || tools.checking ? t("settings.updateChecking") : tools.checkFailed ? t("tools.checkFailed") : tools.status?.update_available ? t("tools.updateAvailable") : t("settings.updateNone")}
								</Badge>
							</div>
							{tools.status ? <div className="pl-6"><ToolVersions tools={tools.status.tools} /></div> : null}
						{tools.updating ? <p className="mt-2 pl-6 text-sm text-muted-foreground">
								{tools.progress?.tool ? t(`tools.${tools.progress.phase}`, { tool: t(`tools.names.${tools.progress.tool}`, tools.progress.tool) }) : t("tools.updating")}
							</p> : null}
						</div>
						{tools.status?.update_available ? <Button type="button" size="sm" className="sm:justify-self-end" disabled={tools.updating || downloadRunning} onClick={() => void onUpdate("tools")}>
							{tools.updating ? <Spinner data-icon="inline-start" /> : null}
							{downloadRunning ? t("settings.updateWaitForDownloads") : tools.updating ? t("settings.updateInProgress") : t("settings.updateAction")}
						</Button> : tools.checkFailed ? <Button type="button" size="sm" variant="outline" className="sm:justify-self-end" disabled={tools.checking} onClick={() => void tools.checkUpdates().catch(() => undefined)}>
							{tools.checking ? <Spinner data-icon="inline-start" /> : null}
							{t("settings.retryCheck")}
						</Button> : null}
					</div>
				</div>
			</section>
			<Dialog open={cookieDialogOpen} onOpenChange={setCookieDialogOpen}>
				<DialogContent>
					<DialogHeader>
						<DialogTitle>{t("settings.cookiesManualTitle")}</DialogTitle>
						<DialogDescription>{t("settings.cookiesManualBody")}</DialogDescription>
					</DialogHeader>
					<a className="text-sm text-primary underline underline-offset-4" href="https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc" onClick={(event) => { event.preventDefault(); void openUrl("https://chromewebstore.google.com/detail/get-cookiestxt-locally/cclelndahbckbenkjhflpdbgdldlbecc"); }}>{t("settings.cookiesExtension")}</a>
					<DialogFooter>
						<Button type="button" variant="outline" onClick={() => setCookieDialogOpen(false)}>{t("settings.notNow")}</Button>
						<Button type="button" disabled={cookiesBusy} onClick={() => void chooseCookiesFile()}>{t("settings.cookiesChooseFile")}</Button>
					</DialogFooter>
				</DialogContent>
			</Dialog>
			<AlertDialog open={clearThumbnailsOpen} onOpenChange={(open) => !thumbnailCacheBusy && setClearThumbnailsOpen(open)}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>{t("settings.clearThumbnailsTitle")}</AlertDialogTitle>
						<AlertDialogDescription>{t("settings.clearThumbnailsBody", { size: thumbnailCacheSize == null ? "—" : formatBytes(thumbnailCacheSize) })}</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={thumbnailCacheBusy}>{t("settings.clearThumbnailsCancel")}</AlertDialogCancel>
						<AlertDialogAction disabled={thumbnailCacheBusy} onClick={() => void confirmClearThumbnails()}>
							{thumbnailCacheBusy ? <Spinner /> : null}{t("settings.clearThumbnailsConfirm")}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
			<p className="text-right text-xs text-muted-foreground">
				made with <span className="text-red-500">❤️</span> laot
			</p>
		</PageShell>
	);
}
