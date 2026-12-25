/** Returns a runner that executes the tasks of one key one after another. */
export function createLock() {
    // shortcut: in-process lock, move to database transactions if a second backend instance ever runs
    const tails = new Map<string, Promise<unknown>>()
    return <T>(key: string, run: () => Promise<T>): Promise<T> => {
        const next = (tails.get(key) ?? Promise.resolve()).catch(() => {}).then(run)
        tails.set(key, next)
        return next
    }
}
