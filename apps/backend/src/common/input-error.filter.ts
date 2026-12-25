import { ArgumentsHost, Catch, ExceptionFilter } from '@nestjs/common'
import { ParseError } from '@dart/shared'
import { Error as MongooseError } from 'mongoose'
import type { Response } from 'express'

/** Bad input that only shows up deeper down: an unknown dart or a malformed id. */
@Catch(ParseError, MongooseError.CastError)
export class InputErrorFilter implements ExceptionFilter {
    catch(error: Error, host: ArgumentsHost) {
        const status = error.name === 'CastError' ? 404 : 400
        host.switchToHttp().getResponse<Response>().status(status)
            .json({ statusCode: status, message: status === 404 ? 'Not Found' : error.message })
    }
}
