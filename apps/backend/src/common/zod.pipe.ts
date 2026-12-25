import { BadRequestException, PipeTransform } from '@nestjs/common'

/** The part of a zod schema the pipe needs; the schemas themselves live in @dart/shared. */
interface Schema<T> {
    safeParse(value: unknown):
        | { success: true; data: T }
        | { success: false; error: { issues: { path: (string | number)[]; message: string }[] } }
}

/** Validates a request body and drops the fields the schema does not name. */
export class ZodPipe<T> implements PipeTransform {
    constructor(private readonly schema: Schema<T>) { }

    transform(value: unknown): T {
        const result = this.schema.safeParse(value ?? {})
        if (!result.success) {
            throw new BadRequestException(result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`))
        }
        return result.data
    }
}
