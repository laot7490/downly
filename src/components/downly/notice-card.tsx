import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { XIcon, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type Props = {
	icon: LucideIcon;
	title: string;
	description: string;
	onClose: () => void;
	children: ReactNode;
};

export function NoticeCard({ icon: Icon, title, description, onClose, children }: Props) {
	const { t } = useTranslation();

	return (
		<Card size="sm" className="pointer-events-auto relative gap-2.5 border bg-popover px-3 text-popover-foreground shadow-lg motion-safe:animate-in motion-safe:fade-in motion-safe:slide-in-from-bottom-2">
			<div className="flex items-start gap-2.5 pr-7">
				<Icon className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden="true" />
				<div className="min-w-0">
					<h2 className="text-sm font-semibold">{title}</h2>
					<p className="mt-1.5 text-sm leading-snug text-muted-foreground">{description}</p>
				</div>
			</div>
			<Button type="button" variant="ghost" size="icon-sm" className="absolute top-1.5 right-1.5" aria-label={t("notices.close", { title })} onClick={onClose}>
				<XIcon aria-hidden="true" />
			</Button>
			{children}
		</Card>
	);
}
