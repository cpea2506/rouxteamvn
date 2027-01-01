import { StudioError, type Failure } from "./shared/lessons.ts";
import { say, type StudioKey } from "./messages.ts";

export interface Alert {
    key: StudioKey;
    /** What failed, or nothing for a message that is not about a request. */
    failure?: Failure;
    detail?: string;
}

const WORDS: Record<Exclude<Failure, "changed">, StudioKey> = {
    meanwhile: "failedMeanwhile",
    outdated: "failedOutdated",
    linking: "failedLinking",
    busy: "failedBusy",
    invalid: "failedInvalid",
    unfinished: "failedUnfinished",
    longCube: "failedLongCube",
    unnamed: "failedUnnamed",
    build: "failedBuild",
    server: "failedServer",
    forbidden: "failedForbidden",
    unpublished: "failedUnpublished",
    lastPublisher: "failedLastPublisher",
    personExists: "failedPersonExists",
    personGone: "failedPersonGone",
    personName: "failedPersonName",
    offline: "failedOffline",
    expired: "failedExpired",
    wrongSignIn: "failedSignIn",
    wrongPassword: "failedPassword",
    tooManyTries: "failedTries",
    unlisted: "failedUnlisted",
    linked: "failedLinked",
    fixed: "isFixed",
    parent: "failedParent",
    exists: "failedExists",
    picture: "failedPicture",
    embedAddress: "failedEmbedAddress",
    embedSilent: "failedEmbedSilent",
    embedClosed: "failedEmbedClosed",
};

/** Failures whose detail helps the writer, and is not only for the console. */
const DETAILED = new Set<Failure>(["invalid", "unfinished", "longCube", "build", "linked", "linking"]);
/** Failures after which the menu here may no longer be the one that is kept. */
const UNSETTLING = new Set<Failure>(["build", "outdated", "meanwhile"]);

/** Failures of whoever is signed in and not of what they did, so they count for all of Studio. */
const SHUT = new Set<Failure>(["expired", "unlisted"]);

export const isShut = (failure: Failure | undefined): boolean => Boolean(failure && SHUT.has(failure));

export const isUnsettling = (failure: Failure): boolean => UNSETTLING.has(failure);

/** Failures whose detail lists pages by their addresses. */
const LISTING = new Set<Failure>(["linked", "linking"]);

/** Failures of something that is only half written, which saving without being asked keeps quiet about. */
const HALF_WRITTEN = new Set<Failure>(["invalid", "unfinished", "longCube", "unnamed"]);

export const isHalfWritten = (failure: Failure): boolean => HALF_WRITTEN.has(failure);

/** Failures that pass by themselves, so the same change can be saved a little later. */
const PASSING = new Set<Failure>(["offline", "server", "busy"]);

export const isPassing = (failure: Failure): boolean => PASSING.has(failure);

function detailOf({ failure, message }: StudioError, titleOf: (path: string) => string | undefined): string {
    if (LISTING.has(failure)) {
        return (
            message
                .split(", ")
                // A page that was deleted has no name any more.
                .map((path) => `“${titleOf(path) ?? `/${path}`}”`)
                .join(", ")
        );
    }

    if (failure === "unfinished") {
        const [kind, ...labels] = message.split(" ");

        const names = labels.map((label) => {
            const [key, locale] = label.split("/");

            return `${say(key as StudioKey)}${locale ? ` (${locale.toUpperCase()})` : ""}`;
        });

        return `${say(`widget-${kind}` as StudioKey)}: ${names.join(", ")}`;
    }

    return message;
}

export const alertOf = (
    error: StudioError,
    titleOf: (path: string) => string | undefined = () => undefined,
): Alert => ({
    failure: error.failure,
    // A newer server may name a failure that this page does not know yet.
    key: (WORDS as Partial<Record<Failure, StudioKey>>)[error.failure] ?? "failedServer",
    detail: DETAILED.has(error.failure) ? detailOf(error, titleOf) : undefined,
});

export const textOf = ({ key, detail }: Alert): string => [say(key), detail].filter(Boolean).join(" ");

/** Does something for a form that tells itself what is wrong, and returns that. */
export async function attempt(work: () => Promise<unknown>): Promise<string> {
    try {
        await work();

        return "";
    } catch (error) {
        if (!(error instanceof StudioError)) {
            throw error;
        }

        return textOf(alertOf(error));
    }
}
