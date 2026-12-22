import { useEffect, useState, type ReactNode } from "react";
import { convertFileSrc } from "@tauri-apps/api/core";
import { BrandMark } from "@/components/downly/brand-mark";
import { Card, CardContent } from "@/components/ui/card";

type Props = {
	thumbnail: string | null;
	title: string;
	leading?: ReactNode;
	meta?: ReactNode;
	actions?: ReactNode;
};

export function MediaRow({ thumbnail, title, leading, meta, actions }: Props) {
	const thumbnailSrc = thumbnail && !/^https?:\/\//i.test(thumbnail) ? convertFileSrc(thumbnail) : null;
	const [thumbnailFailed, setThumbnailFailed] = useState(false);
	useEffect(() => setThumbnailFailed(false), [thumbnailSrc]);
	return (
		<Card size="sm" className="border border-border ring-0">
			<CardContent className="flex items-center gap-3">
				{leading}
				{thumbnailSrc && !thumbnailFailed ? (
					<img src={thumbnailSrc} alt="" className="size-12 rounded-md object-cover" onError={() => setThumbnailFailed(true)} />
				) : (
					<div className="flex size-12 items-center justify-center rounded-md bg-muted">
						<BrandMark className="size-5 opacity-50" />
					</div>
				)}
				<div className="flex min-w-0 flex-1 flex-col gap-1.5">
					<p className="truncate text-sm font-medium text-foreground">{title}</p>
					{meta}
				</div>
				{actions ? <div className="flex shrink-0 items-center gap-1">{actions}</div> : null}
			</CardContent>
		</Card>
	);
}
