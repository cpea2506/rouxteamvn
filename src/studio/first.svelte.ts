/** How far somebody is with their first lesson, which stays while they look at another page of Studio. */
export const progress = $state({ at: 0, hasPlayed: false, hasRead: false });

export const startAgain = (): void => {
    Object.assign(progress, { at: 0, hasPlayed: false, hasRead: false });
};
