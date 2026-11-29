import { useTranslation } from "react-i18next";
import { ChevronRightIcon } from "lucide-react";
import type { ToolVersion } from "@/lib/downly";

export function ToolVersions({ tools }: { tools: ToolVersion[] }) {
	const { t } = useTranslation();

	return (
		<ul className="mt-2 space-y-1 text-sm/5">
			{tools.filter((tool) => tool.id !== "ffprobe").map((tool) => (
				<li key={tool.id} className="flex flex-wrap items-baseline gap-x-2">
					<span className="font-medium">{t(`tools.names.${tool.id}`, tool.id)}</span>
					<span className="min-w-0 break-all text-xs/5 text-muted-foreground">
						{tool.update_version ? (
							<>
								<span className="sr-only">{t("tools.versionChange", { current: tool.version ?? "—", target: tool.update_version })}</span>
								<span aria-hidden="true" className="inline-flex flex-wrap items-baseline gap-x-1">
									<span className="min-w-0 break-all">{tool.version ?? "—"}</span>
									<ChevronRightIcon className="size-3.5 shrink-0 self-center" />
									<span>{tool.update_version}</span>
								</span>
							</>
						) : tool.version ?? "—"}
					</span>
				</li>
			))}
		</ul>
	);
}
