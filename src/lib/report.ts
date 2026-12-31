import { targetOf } from "./links.ts";
import type { Locale } from "./types.ts";

/** Leads from any page to the form for reports, which opens over the page that is open. */
export const REPORT_LINK = "/#report";
/** Most letters of a report. */
export const MAX_REPORT = 2000;

export interface NewReport {
    /** The page it is about, and the heading or the cube there, or empty. */
    path: string;
    anchor: string;
    locale: Locale;
    text: string;
}

const FORM = targetOf(REPORT_LINK);

export const isReportLink = ({ path, anchor }: { path: string; anchor: string }): boolean =>
    path === FORM?.path && anchor === FORM.anchor;

/** Sends a report to an address of Studio, and tells whether it arrived. */
export async function sendReport(address: string, report: NewReport): Promise<boolean> {
    try {
        const { ok } = await fetch(address, {
            method: "POST",
            headers: { "content-type": "application/json" },
            body: JSON.stringify(report),
            signal: AbortSignal.timeout(20_000),
        });

        return ok;
    } catch {
        return false;
    }
}
