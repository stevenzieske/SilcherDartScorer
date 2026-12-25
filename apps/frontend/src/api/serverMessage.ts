import { isAxiosError } from 'axios'

/** The server's reason for refusing, if it gave one. */
export const serverMessage = (error: unknown, fallback: string): string => {
    const message = isAxiosError<{ message?: unknown }>(error) ? error.response?.data?.message : undefined
    return typeof message === 'string' ? message : fallback
}
