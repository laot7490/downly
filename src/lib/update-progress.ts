export function updateDownloadPercent(received: number, total: number | null): number | null {
	return total && total > 0 ? Math.min(100, Math.floor(received / total * 100)) : null;
}
